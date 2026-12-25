import json
from django.test import Client, TestCase, override_settings
from django.contrib.auth import get_user_model
from .models import Order, CustomerProfile

class StoreTests(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.client.get("/")
        self.payload = {
            "recipient":"Demo Customer",
            "city":"Raipur",
            "state":"Chhattisgarh",
            "phone":"9999999999",
            "address":"123 Example Street",
            "pin":"492001",
            "payment":"paytm",
            "cart":{"blueberry":2},
            "total":1
        }

    def post(self, endpoint, body):
        return self.client.post("/api/" + endpoint + "/", json.dumps(body), content_type="application/json", HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value)

    def register(self, username="testcustomer"):
        return self.post("register",{"username":username,"password":"TestPassword!543210","email":""})

    def test_home_assets(self):
        self.assertContains(self.client.get("/"), 'data-mode="server"')
        for file in ("/styles.css","/script.js","/catalog.js","/assets/hero.gif","/assets/protein-concepts.png","/assets/lemon-lime.png"):
            response = self.client.get(file)
            self.assertEqual(response.status_code,200)
            self.assertTrue(response.streaming)
            response.close()

    def test_authentication_and_csrf(self):
        self.assertEqual(self.client.post("/api/register/",{}).status_code,403)
        response = self.register()
        self.assertEqual(response.status_code,201)
        self.assertTrue(get_user_model().objects.get(username="testcustomer").check_password("TestPassword!543210"))
        self.assertEqual(self.post("logout",{}).status_code,200)
        self.assertEqual(self.post("login",{"username":"testcustomer","password":"wrong"}).status_code,401)
        self.assertEqual(self.post("login",{"username":"testcustomer","password":"TestPassword!543210"}).status_code,200)

    def test_price_calculated_on_server(self):
        self.assertEqual(self.post("checkout",self.payload).status_code,401)
        self.register()
        response = self.post("checkout",self.payload)
        self.assertEqual(response.status_code,201)
        self.assertEqual(response.json()["order"]["total"],487)
        self.assertEqual(Order.objects.count(),1)
        self.assertEqual(self.client.get("/api/orders/").json()["orders"][0]["payment"],"paytm")

    def test_invalid_quantity_and_product(self):
        self.register()
        for cart in ({"blueberry":-1},{"blueberry":True},{"invalid":1},{"blueberry":100},{}):
            self.assertEqual(self.post("checkout",{**self.payload,"cart":cart}).status_code,400)
        self.assertEqual(Order.objects.count(),0)

    def test_orders_private_to_user(self):
        self.register()
        self.post("checkout",self.payload)
        self.post("logout",{})
        self.register("othercustomer")
        self.assertEqual(self.client.get("/api/orders/").json()["orders"], [])

    def test_cod_and_free_delivery(self):
        self.register()
        response = self.post("checkout",{**self.payload,"cart":{"chocolate":4,"lime":1},"payment":"cod"})
        self.assertEqual(response.status_code,201)
        self.assertEqual(response.json()["order"]["shipping"],0)
        self.assertEqual(response.json()["order"]["total"],1145)

    def test_save_profile_and_order_delivery_snapshot(self):
        self.register()
        response = self.post("profile", {**self.payload, "landmark":"Example park"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["user"]["address"], self.payload["address"])
        response = self.post("checkout", {**self.payload, "address":"456 Sample Road", "save_address":True})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["order"]["phone"], self.payload["phone"])
        self.assertEqual(CustomerProfile.objects.get().address, "456 Sample Road")
        self.post("profile", {**self.payload, "address":"Another address"})
        self.assertEqual(Order.objects.get().address, "456 Sample Road")
        self.assertEqual(self.client.get("/api/session/").json()["user"]["address"], "Another address")

    def test_coupon_server_validation_and_discount(self):
        self.register()
        response = self.post("checkout", {**self.payload, "cart":{"blueberry":4}, "coupon":"daypack10","discount":99999})
        self.assertEqual(response.status_code, 201)
        order = response.json()["order"]
        self.assertEqual(order["subtotal"],876)
        self.assertEqual(order["discount"],87)
        self.assertEqual(order["total"],838)
        response = self.post("checkout", {**self.payload,"cart":{"blueberry":4},"coupon":"MIX50"})
        self.assertEqual(response.json()["order"]["total"],875)
        for coupon in ("MIX50","DAYPACK10","INVALID"):
            self.assertEqual(self.post("checkout", {**self.payload,"coupon":coupon}).status_code,400)
        self.assertEqual(Order.objects.count(),2)

    def test_invalid_delivery(self):
        self.register()
        for patch in ({"phone":"123"},{"state":""},{"pin":"x"},{"address":""}):
            self.assertEqual(self.post("checkout",{**self.payload,**patch}).status_code,400)
        self.assertEqual(Order.objects.count(),0)

    @override_settings(DEBUG=True)
    def test_demo_otp_one_time_and_profile(self):
        response = self.post("otp/request",{"name":"Demo Customer","phone":"9999999999"})
        self.assertEqual(response.status_code,200)
        code = response.json()["demo_code"]
        self.assertRegex(code,r"^[0-9]{6}$")
        wrong = "000000" if code != "000000" else "111111"
        self.assertEqual(self.post("otp/verify",{"code":wrong}).status_code,400)
        response = self.post("otp/verify",{"code":code})
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()["user"]["phone"],"9999999999")
        self.assertFalse(get_user_model().objects.get(username="demo_mobile_9999999999").has_usable_password())
        self.assertEqual(self.post("otp/verify",{"code":code}).status_code,400)

    @override_settings(DEBUG=True)
    def test_demo_otp_expiry(self):
        response = self.post("otp/request",{"name":"Demo Customer","phone":"9999999999"})
        code = response.json()["demo_code"]
        session = self.client.session
        challenge = session["daypack_demo_otp"]
        challenge["expires"] = 0
        session["daypack_demo_otp"] = challenge
        session.save()
        self.assertEqual(self.post("otp/verify",{"code":code}).status_code,400)

    @override_settings(DEBUG=False)
    def test_otp_unavailable_in_production(self):
        self.assertEqual(self.post("otp/request",{"name":"Demo Customer","phone":"9999999999"}).status_code,403)
        self.assertEqual(self.post("otp/verify",{"code":"123456"}).status_code,403)

    def test_twenty_flavour_catalogue_and_new_drink(self):
        from .views import CATALOG
        self.assertEqual(len(CATALOG),20)
        self.assertEqual(sum(p["category"]=="protein" for p in CATALOG.values()),16)
        self.assertTrue(all(p["taste"] and p["occasion"] and p["benefit"] for p in CATALOG.values()))
        self.register()
        response = self.post("checkout",{**self.payload,"cart":{"peach":1,"lychee":1},"payment":"cod"})
        self.assertEqual(response.status_code,201)
        order=response.json()["order"]
        self.assertEqual(order["status"],"order_saved")
        self.assertEqual(order["subtotal"],438)
        self.assertEqual(order["total"],487)

    def test_order_receipt_assets(self):
        self.assertContains(self.client.get("/"),"Continue shopping")
        self.assertContains(self.client.get("/"),"Thank you for shopping with DayPack Protein App.")
        for filename in ("hero-hold.png","protein-flavours.png"):
            response=self.client.get("/assets/"+filename)
            self.assertEqual(response.status_code,200)
            response.close()

class RecreateTests(TestCase):
    def setUp(self):
        from .models import RecreateSubmission
        self.model = RecreateSubmission
        self.user = get_user_model().objects.create_user(username="creator", password="TestPassword!543210")
        self.other = get_user_model().objects.create_user(username="other", password="TestPassword!543210")
        self.client.force_login(self.user)
        self.payload = {
            "recipient": "Demo Customer", "city": "Raipur", "state": "Chhattisgarh",
            "phone": "9999999999", "address": "123 Example Street", "pin": "492001",
            "payment": "cod", "cart": {"blueberry": 6}
        }

    def order(self, cans=20, status="delivered"):
        return Order.objects.create(order_id="DP-TEST", user=self.user, recipient="Demo",
                                    city="Raipur", pin="492001", items=[{"id":"lime", "name":"Lemon Lime","qty":cans,"price":149}],
                                    subtotal=cans*149, shipping=0, total=cans*149, payment="cod", status=status)

    def upload(self, color="orange", **kwargs):
        from io import BytesIO
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        image = BytesIO()
        Image.new("RGB", (80,80), color=color).save(image, "PNG")
        return self.client.post("/api/recreate/submit/", {"title":"Can art", "description":"Reused cans for art", "cans":10,
                                "original":"on", "photo":SimpleUploadedFile("craft.png",image.getvalue(),content_type="image/png"), **kwargs})

    def approve(self, s, values=(38,27,18,9)):
        from .recreate import decide
        s.creativity,s.reuse,s.design,s.usefulness = values
        s.feedback = "Creative design, clearly visible cans."
        s.save()
        return decide(s.pk, True)

    def checkout(self, code, cart=None):
        return self.client.post("/api/checkout/", json.dumps({**self.payload,"coupon":code, "cart":cart or self.payload["cart"]}), content_type="application/json")

    def test_delivered_only_and_reservation(self):
        order = self.order(status="order_saved")
        self.assertEqual(self.upload().status_code,400)
        order.status = "delivered"
        order.save()
        self.assertEqual(self.upload().status_code,201)
        self.assertEqual(self.client.get("/api/recreate/").json()["available"],10)
        self.assertEqual(self.upload(color="green", cans=15).status_code,400)
        self.assertEqual(self.upload().status_code,400)

    def test_private_photo_and_gallery_consent(self):
        self.order()
        self.assertEqual(self.upload(gallery_consent="on").status_code,201)
        s = self.model.objects.get()
        url = f"/api/recreate/photo/{s.pk}/"
        self.assertEqual(self.client.get(url).status_code,200)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(url).status_code,404)
        self.assertEqual(self.client.get("/api/recreate/").json()["submissions"],[])
        self.approve(s)
        self.assertEqual(self.client.get(url).status_code,200)
        gallery = self.client.get("/api/recreate/").json()["gallery"]
        self.assertEqual(len(gallery),1)
        self.assertNotIn("coupon",gallery[0])
        self.assertNotIn("description",gallery[0])

    def test_percent_reward_checkout_and_single_use(self):
        self.order()
        self.assertEqual(self.upload().status_code,201)
        s = self.approve(self.model.objects.get())
        self.assertEqual(s.score,92)
        self.assertEqual(s.reward_percent,25)
        self.assertEqual(s.reward_cap,200)
        self.client.force_login(self.other)
        self.assertEqual(self.checkout(s.coupon).status_code,400)
        self.client.force_login(self.user)
        self.assertEqual(self.checkout(s.coupon,{"lime":1}).status_code,400)
        response = self.checkout(s.coupon)
        self.assertEqual(response.status_code,201)
        self.assertEqual(response.json()["order"]["discount"],200)
        self.assertEqual(self.checkout(s.coupon).status_code,400)
        s.refresh_from_db()
        self.assertIsNotNone(s.redeemed_at)

    def test_free_can_and_expiration(self):
        from datetime import timedelta
        from django.utils import timezone
        self.order()
        self.assertEqual(self.upload(cans=5).status_code,201)
        s = self.approve(self.model.objects.get())
        self.assertTrue(s.free_can)
        self.assertEqual(self.checkout(s.coupon,{"blueberry":5}).status_code,400)
        response=self.checkout(s.coupon,{"blueberry":5,"lime":1})
        self.assertEqual(response.status_code,201)
        from .views import CATALOG
        self.assertEqual(response.json()["order"]["discount"],CATALOG["lime"]["price"])
        self.assertEqual(self.upload(cans=15,color="green").status_code,201)
        s2 = self.approve(self.model.objects.get(cans=15))
        s2.expires_at=timezone.now()-timedelta(days=1)
        s2.save()
        self.assertEqual(self.checkout(s2.coupon).status_code,400)

    def test_rejection_and_validation(self):
        from .recreate import decide, reward_tier
        self.order()
        self.assertEqual(self.upload().status_code,201)
        s=self.model.objects.get()
        with self.assertRaises(ValueError):
            decide(s.pk, True)
        s.feedback="Please show the reused cans more clearly."
        s.save()
        decide(s.pk,False)
        self.assertEqual(self.client.get("/api/recreate/").json()["available"],20)
        self.assertEqual(reward_tier(20,90),(50,350,False))
        self.assertEqual(reward_tier(15,85),(30,250,False))
        self.assertEqual(reward_tier(10,70),(20,150,False))
        self.assertEqual(reward_tier(5,59),(0,0,False))

    def test_upload_invalid_file_and_anonymous(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.order()
        self.assertEqual(self.client.post("/api/recreate/submit/", {"title":"Fake", "description":"Not a valid photo","cans":5,"original":"on",
            "photo":SimpleUploadedFile("bad.jpg",b"<script>bad</script>",content_type="image/jpeg")}).status_code,400)
        self.client.logout()
        self.assertEqual(self.upload().status_code,401)

    def test_admin_workflow(self):
        o=self.order(status="order_saved")
        admin=get_user_model().objects.create_superuser(username="reviewer",password="TestPassword!98376",email="")
        self.client.force_login(admin)
        response=self.client.post("/admin/store/order/", {"action":"mark_delivered","_selected_action":[o.pk]})
        self.assertEqual(response.status_code,302)
        o.refresh_from_db()
        self.assertEqual(o.status,"delivered")
        self.client.force_login(self.user)
        self.assertEqual(self.upload().status_code,201)
        s=self.model.objects.get()
        self.client.force_login(admin)
        response=self.client.get(f"/admin/store/recreatesubmission/{s.pk}/change/")
        self.assertContains(response,"Submitted photo")
        response=self.client.post(f"/admin/store/recreatesubmission/{s.pk}/change/",{"creativity":38,"reuse":27,"design":18,"usefulness":9,"feedback":"Nice creation","_save":"Save"})
        self.assertEqual(response.status_code,302)
        response=self.client.post("/admin/store/recreatesubmission/",{"action":"approve_creations","_selected_action":[s.pk]})
        self.assertEqual(response.status_code,302)
        s.refresh_from_db()
        self.assertEqual(s.status,"approved")
        self.assertTrue(s.coupon)

    def test_advisory_ai_consent_and_validated_result(self):
        from unittest.mock import patch, MagicMock
        from .recreate import ai_review
        self.order()
        self.assertEqual(self.upload(ai_consent="on").status_code,201)
        s=self.model.objects.get()
        result={"output":[{"type":"message","content":[{"type":"output_text","text":json.dumps({"creativity":35,"reuse":24,"design":16,"usefulness":8,"feedback":"Some cans visible."})}]}]}
        response=MagicMock()
        response.__enter__.return_value.read.return_value=json.dumps(result).encode()
        with patch.dict("os.environ",{"OPENAI_API_KEY":"test-only-key","DAYPACK_VISION_MODEL":"test-model"}), patch("store.recreate.urlopen",return_value=response) as url:
            review=ai_review(s)
            self.assertEqual(review["creativity"],35)
            self.assertEqual(s.status,"pending")
            self.assertIsNone(s.coupon)
            self.assertEqual(url.call_count,1)
            s.ai_consent=False
            with self.assertRaises(ValueError):
                ai_review(s)
            self.assertEqual(url.call_count,1)

    def test_gallery_opt_out_stays_private_after_approval(self):
        self.order()
        self.assertEqual(self.upload().status_code,201)
        s=self.approve(self.model.objects.get())
        self.client.force_login(self.other)
        self.assertEqual(self.client.get("/api/recreate/photo/%d/" % s.pk).status_code,404)
        self.assertEqual(self.client.get("/api/recreate/").json()["gallery"],[])

class WelcomeOfferTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username="welcome_customer", password="TestWelcome!543210")
        self.client.force_login(self.user)
        self.payload = {"recipient":"First Customer","city":"Raipur","state":"Chhattisgarh","phone":"9999999999",
                        "address":"123 Example Street","pin":"492001","payment":"cod","cart":{"blueberry":5,"lime":1}}

    def checkout(self, **changes):
        return self.client.post("/api/checkout/", json.dumps({**self.payload,**changes}),content_type="application/json")

    def test_session_eligibility_and_automatic_free_can(self):
        from .views import CATALOG
        self.assertTrue(self.client.get("/api/session/").json()["user"]["welcome_eligible"])
        response=self.checkout()
        self.assertEqual(response.status_code,201)
        order=response.json()["order"]
        self.assertEqual(order["coupon"],"WELCOME6")
        self.assertEqual(order["discount"],CATALOG["lime"]["price"])
        self.assertEqual(sum(item["qty"] for item in order["items"]),6)
        self.assertEqual(order["total"],order["subtotal"]+order["shipping"]-order["discount"])
        self.assertFalse(self.client.get("/api/session/").json()["user"]["welcome_eligible"])
        response=self.checkout()
        self.assertEqual(response.status_code,201)
        self.assertEqual(response.json()["order"]["discount"],0)
        self.assertEqual(self.checkout(coupon="WELCOME6").status_code,400)

    def test_five_cans_do_not_qualify(self):
        self.assertEqual(self.checkout(cart={"blueberry":5},coupon="WELCOME6").status_code,400)
        response=self.checkout(cart={"blueberry":5})
        self.assertEqual(response.status_code,201)
        self.assertEqual(response.json()["order"]["discount"],0)

    def test_same_flavour_free_and_quantity_more_than_six(self):
        from .views import CATALOG
        response=self.checkout(cart={"blueberry":7},coupon="WELCOME6")
        self.assertEqual(response.status_code,201)
        self.assertEqual(response.json()["order"]["discount"],CATALOG["blueberry"]["price"])

    def test_non_stackable_existing_coupon(self):
        response=self.checkout(coupon="DAYPACK10")
        self.assertEqual(response.status_code,201)
        order=response.json()["order"]
        self.assertEqual(order["coupon"],"DAYPACK10")
        self.assertEqual(order["discount"],min(order["subtotal"]//10,200))
        self.assertEqual(self.checkout(coupon="WELCOME6").status_code,400)

    def test_tier_buttons_and_welcome_cart_markup(self):
        response=self.client.get("/")
        for tier in ("free","20","25","30","50"):
            self.assertContains(response,f'data-eco-tier="{tier}"')
        self.assertContains(response,'id="welcome-cart"')
        self.assertContains(response,'id="eco-tier-detail"')
