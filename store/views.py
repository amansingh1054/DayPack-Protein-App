import json
import mimetypes
import re
import secrets
import time
from django.contrib.auth.hashers import make_password, check_password
from pathlib import Path

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from django.utils import timezone
from .models import Order, CustomerProfile
from .recreate import calculate_reward

BASE = settings.BASE_DIR
CATALOG = {p["id"]: p for p in json.loads((BASE / "catalog.json").read_text(encoding="utf-8"))}
User = get_user_model()

def error(message, status=400):
    return JsonResponse({"error": message}, status=status)

def data(request):
    try:
        parsed = json.loads(request.body)
        return parsed if isinstance(parsed, dict) else None
    except (ValueError, UnicodeDecodeError):
        return None

def user_data(user):
    if not user.is_authenticated:
        return None
    profile = CustomerProfile.objects.filter(user=user).first()
    return {"username": user.get_username(), "welcome_eligible": not user.daypack_orders.exists(), **{field: getattr(profile, field, "") for field in ("name", "phone", "address", "city", "state", "pin", "landmark")}}

def serialize(order):
    return {
        "order_id": order.order_id,
        "created_at": timezone.localtime(order.created_at).strftime("%d %b %Y, %H:%M"),
        "payment": order.payment,
        "status": order.status,
        "items": order.items,
        "subtotal": order.subtotal,
        "shipping": order.shipping,
        "coupon": order.coupon,
        "discount": order.discount,
        "recipient": order.recipient,
        "phone": order.phone,
        "address": order.address,
        "city": order.city,
        "state": order.state,
        "pin": order.pin,
        "landmark": order.landmark,
        "total": order.total,
    }

@ensure_csrf_cookie
@require_GET
def index(request):
    content = (BASE / "index.html").read_text(encoding="utf-8").replace('data-mode="demo"', 'data-mode="server"')
    return HttpResponse(content, content_type="text/html; charset=utf-8")

@require_GET
def frontend_file(request, filename):
    if filename not in {"styles.css", "script.js", "catalog.js"}:
        raise Http404
    return FileResponse((BASE / filename).open("rb"), content_type=mimetypes.guess_type(filename)[0])

@require_GET
def asset(request, filename):
    if not re.fullmatch(r"[a-zA-Z0-9_-]+\.(png|jpg|jpeg|gif|webp)", filename):
        raise Http404
    path = BASE / "assets" / filename
    if not path.is_file():
        raise Http404
    return FileResponse(path.open("rb"), content_type=mimetypes.guess_type(filename)[0])

@ensure_csrf_cookie
@require_GET
def session(request):
    return JsonResponse({"user": user_data(request.user)})

@require_POST
def register(request):
    body = data(request)
    if not body:
        return error("Enter a username and password.")
    username, password, email = body.get("username"), body.get("password"), body.get("email", "")
    if not isinstance(username, str) or not re.fullmatch(r"[\w.@+-]{3,150}", username):
        return error("Use a username of 3–150 letters, digits or @ . + - _ characters.")
    if username.lower().startswith("demo_mobile_"):
        return error("Choose a different username.")
    if not isinstance(password, str) or len(password) > 256:
        return error("Enter a valid password.")
    name = body.get("name", "")
    phone = body.get("phone", "")
    if not isinstance(name, str) or len(name.strip()) > 80 or (name and len(name.strip()) < 2):
        return error("Enter a valid name.")
    if not isinstance(phone, str) or (phone and not re.fullmatch(r"[0-9]{10}", phone)):
        return error("Enter a 10-digit mobile number.")
    if not isinstance(email, str) or len(email) > 254:
        return error("Enter a valid email or leave it blank.")
    try:
        if email:
            validate_email(email)
        new_user = User(username=username, email=email)
        validate_password(password, user=new_user)
        with transaction.atomic():
            new_user.set_password(password)
            new_user.save()
            CustomerProfile.objects.create(user=new_user, name=name.strip(), phone=phone)
    except ValidationError as exc:
        return error(" ".join(exc.messages))
    except IntegrityError:
        return error("That username is already registered.")
    login(request, new_user)
    return JsonResponse({"user": user_data(new_user)}, status=201)

@require_POST
def login_view(request):
    body = data(request)
    if not body or not isinstance(body.get("username"), str) or not isinstance(body.get("password"), str):
        return error("Enter your username and password.")
    if len(body["username"]) > 150 or len(body["password"]) > 256:
        return error("Invalid username or password.", 401)
    user = authenticate(request, username=body["username"], password=body["password"])
    if user is None:
        return error("Invalid username or password.", 401)
    login(request, user)
    return JsonResponse({"user": user_data(user)})

@require_POST
def logout_view(request):
    logout(request)
    return JsonResponse({"user": None})

@require_GET
def orders(request):
    if not request.user.is_authenticated:
        return error("Sign in to view your orders.", 401)
    return JsonResponse({"orders": [serialize(o) for o in request.user.daypack_orders.order_by("-created_at")[:100]]})

@require_POST
def checkout(request):
    if not request.user.is_authenticated:
        return error("Sign in before checking out.", 401)
    body = data(request)
    if not body:
        return error("Invalid order.")
    cart = body.get("cart")
    if not isinstance(cart, dict) or not cart or len(cart) > len(CATALOG):
        return error("Your cart is empty or invalid.")
    items = []
    subtotal = 0
    for product_id, qty in cart.items():
        if product_id not in CATALOG or type(qty) is not int or not 1 <= qty <= 99:
            return error("Invalid product or quantity.")
        product = CATALOG[product_id]
        subtotal += product["price"] * qty
        items.append({"id": product_id, "name": product["name"], "price": product["price"], "qty": qty})
    try:
        fields = delivery_fields(body)
    except ValueError as exc:
        return error(str(exc))
    payment = body.get("payment")
    if payment not in ("paytm", "cod"):
        return error("Choose a payment method.")
    shipping = 0 if subtotal >= 999 else 49
    try:
        with transaction.atomic():
            raw = body.get("coupon", "")
            if not isinstance(raw, str) or len(raw) > 24:
                raise ValueError("Enter a valid coupon.")
            coupon = raw.strip().upper()
            reward = None
            User.objects.select_for_update().get(pk=request.user.pk)
            count = sum(item["qty"] for item in items)
            if not coupon and count >= 6 and not request.user.daypack_orders.exists():
                coupon = "WELCOME6"
            if coupon == "WELCOME6":
                if request.user.daypack_orders.exists():
                    raise ValueError("Welcome offer is available only on the first order.")
                if count < 6:
                    raise ValueError("Add at least six cans to get the lowest-priced can free.")
                discount = min(item["price"] for item in items)
            elif coupon.startswith("ECO-"):
                reward, discount = calculate_reward(request.user, coupon, subtotal, items, lock=True)
            else:
                coupon, discount = coupon_discount(coupon, subtotal)
            order = Order.objects.create(
                order_id="DP-" + secrets.token_hex(8).upper(),
                user=request.user,
                recipient=fields["name"],
                phone=fields["phone"],
                address=fields["address"],
                city=fields["city"],
                state=fields["state"],
                pin=fields["pin"],
                landmark=fields["landmark"],
                items=items,
                subtotal=subtotal,
                shipping=shipping,
                coupon=coupon,
                discount=discount,
                total=subtotal + shipping - discount,
                payment=payment
            )
            if reward:
                now = timezone.now()
                if not type(reward).objects.filter(pk=reward.pk, redeemed_at__isnull=True, expires_at__gt=now).update(redeemed_at=now):
                    raise ValueError("This reward coupon has already been used or has expired.")
            if body.get("save_address") is True:
                CustomerProfile.objects.update_or_create(user=request.user, defaults=fields)
    except ValueError as exc:
        return error(str(exc))
    return JsonResponse({"order": serialize(order)}, status=201)

def delivery_fields(body, allow_empty_address=False):
    fields = {}
    for name, limit in (("name",80),("phone",10),("city",80),("state",80),("address",250),("pin",6),("landmark",120)):
        v = body.get("recipient", body.get("name", "")) if name == "name" else body.get(name, "")
        if not isinstance(v, str) or len(v.strip()) > limit:
            raise ValueError("Check your delivery details.")
        fields[name] = v.strip()
    if len(fields["name"]) < 2:
        raise ValueError("Enter a recipient name.")
    if not re.fullmatch(r"[0-9]{10}", fields["phone"]):
        raise ValueError("Enter a 10-digit mobile number.")
    address_fields = ("city","state","address","pin","landmark")
    has_address = any(fields[f] for f in address_fields)
    if not allow_empty_address or has_address:
        if not all(fields[f] for f in ("city","state","address")):
            raise ValueError("Complete your address, city and state.")
        if not re.fullmatch(r"[0-9]{6}", fields["pin"]):
            raise ValueError("Enter a six-digit PIN code.")
    return fields

def coupon_discount(raw, subtotal):
    if not isinstance(raw, str) or len(raw) > 24:
        raise ValueError("Enter a valid coupon.")
    code = raw.strip().upper()
    if not code:
        return "", 0
    if code == "DAYPACK10":
        if subtotal < 499:
            raise ValueError("DAYPACK10 requires a subtotal of at least ₹499.")
        return code, min(subtotal // 10, 200)
    if code == "MIX50":
        if subtotal < 799:
            raise ValueError("MIX50 requires a subtotal of at least ₹799.")
        return code, 50
    raise ValueError("This coupon is not available.")

@require_POST
def save_profile(request):
    if not request.user.is_authenticated:
        return error("Sign in first.", 401)
    body = data(request)
    if body is None:
        return error("Invalid profile.")
    try:
        fields = delivery_fields(body, allow_empty_address=True)
    except ValueError as exc:
        return error(str(exc))
    CustomerProfile.objects.update_or_create(user=request.user, defaults=fields)
    return JsonResponse({"user": user_data(request.user)})

@require_POST
def request_otp(request):
    if not settings.DEBUG:
        return error("Demo OTP is disabled outside development.", 403)
    body = data(request) or {}
    name, phone = body.get("name"), body.get("phone")
    if not isinstance(name, str) or not 2 <= len(name.strip()) <= 80:
        return error("Enter a valid demo name.")
    if not isinstance(phone, str) or not re.fullmatch(r"[0-9]{10}", phone):
        return error("Enter a 10-digit demo mobile number.")
    existing = request.session.get("daypack_demo_otp", {})
    now = int(time.time())
    if existing.get("requested", 0) + 15 > now:
        return error("Wait 15 seconds before requesting another code.", 429)
    code = f"{secrets.randbelow(1000000):06d}"
    request.session["daypack_demo_otp"] = {"name": name.strip(), "phone": phone, "hash": make_password(code), "expires": now+300, "requested": now, "attempts": 0}
    return JsonResponse({"demo_code": code, "expires_in": 300})

@require_POST
def verify_otp(request):
    if not settings.DEBUG:
        return error("Demo OTP is disabled outside development.", 403)
    challenge = request.session.get("daypack_demo_otp")
    body = data(request) or {}
    code = body.get("code")
    if not challenge or challenge["expires"] < int(time.time()) or challenge["attempts"] >= 5:
        request.session.pop("daypack_demo_otp", None)
        return error("Code expired or locked. Request another code.", 400)
    challenge["attempts"] += 1
    request.session["daypack_demo_otp"] = challenge
    if not isinstance(code, str) or not re.fullmatch(r"[0-9]{6}", code) or not check_password(code, challenge["hash"]):
        return error("Incorrect demo code.", 400)
    request.session.pop("daypack_demo_otp", None)
    username = "demo_mobile_" + challenge["phone"]
    with transaction.atomic():
        user, created = User.objects.get_or_create(username=username, defaults={"first_name": challenge["name"][:150]})
        if not created and user.has_usable_password():
            return error("This demo account cannot use OTP.", 403)
        if created:
            user.set_unusable_password()
            user.save(update_fields=["password"])
        profile, _ = CustomerProfile.objects.get_or_create(user=user, defaults={"name": challenge["name"], "phone": challenge["phone"]})
        if not user.is_active:
            return error("Account disabled.", 403)
    login(request, user)
    return JsonResponse({"user": user_data(user)})
