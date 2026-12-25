const products = window.DAYPACK_CATALOG;
const byId = Object.fromEntries(products.map(p => [p.id, p]));
const $ = id => document.getElementById(id);
const money = value => new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR",maximumFractionDigits:0}).format(value);
const mode = document.body.dataset.mode;
const server = mode === "server";
const cartKey = "daypack-pro-cart-v1";
let filter = "all";
let query = "";
let sort = "featured";
let cart = {};
let account = null;
let pendingCheckout = false;
let toastTimeout;
let proteinArt = false;
let coupon = "";
let ecoData = null;
let ecoRewards = new Map();
let ecoRequest = 0;
let ecoPreviewUrl = "";
let selectedEcoTier = null;
const ecoTiers = {free:{cans:5,score:60,title:"Buy 5, Get 1 Free",cap:0},20:{cans:10,score:70,title:"20% OFF",cap:150},25:{cans:10,score:85,title:"25% OFF",cap:200},30:{cans:15,score:85,title:"30% OFF",cap:250},50:{cans:20,score:90,title:"50% OFF",cap:350}};
let demoChallenge = null;
let pack = {};
let packSize = 4;
let matches = [];
const couponKey = "daypack-pro-coupon";
const tasteGroups = {
  citrus:["lime","orange","pineapple","green-apple"],
  berry:["cherry","strawberry","blueberry","watermelon","raspberry","grape","peach"],
  tropical:["mango","pineapple","coconut","watermelon","banana","lychee","peach"],
  dessert:["chocolate","vanilla","coffee","banana","pistachio","salted-caramel"]
};
const tasteLabels = {any:"Any taste",citrus:"Citrus & tangy",berry:"Berry & fruity",tropical:"Tropical & juicy",dessert:"Rich & creamy-style"};

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function toast(message) {
  const node = $("toast");
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => node.hidden = true, 2800);
}

function showDialog(id) {
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  const dialog = $(id);
  if (!dialog.open) dialog.showModal();
}

function categoryName(p) {
  return p.category === "sparkling" ? "Sparkling water" : "Protein concept";
}

function visual(p, tag = false) {
  let content;
  if (p.image) {
    content = '<img src="assets/' + p.image + '" alt="Original ' + p.name + ' DayPack can" loading="lazy" width="1800" height="2700">';
  } else if (proteinArt) {
    content = '<div class="concept-art" role="img" aria-label="' + p.name + ' protein drink concept can" style="--art:url(assets/' + (p.art || 'protein-concepts.png') + ');--position:' + p.position[0] + '% ' + p.position[1] + '%"></div>';
  } else {
    content = '<div class="can-fallback" role="img" aria-label="' + p.name + ' conceptual DayPack protein can" style="--can:' + p.can + '"><span class="sun">☀</span><b>DAYPACK</b><small>PROTEIN DRINK</small><strong>' + p.name.toUpperCase() + '</strong></div>';
  }
  return '<div class="product-image" style="--flavour:' + p.background + '">' + (tag ? '<span class="product-type">' + (p.category === "sparkling" ? "Original" : "New concept") + '</span>' : "") + content + '</div>';
}

function renderProducts() {
  let visible = products.filter(p => (filter === "all" || p.category === filter) && (p.name + " " + categoryName(p) + " " + p.description).toLowerCase().includes(query.toLowerCase()));
  if (sort === "price-asc") visible.sort((a,b) => a.price-b.price);
  if (sort === "price-desc") visible.sort((a,b) => b.price-a.price);
  if (sort === "name") visible.sort((a,b) => a.name.localeCompare(b.name));
  $("result-count").textContent = visible.length + " of " + products.length + " drinks";
  $("empty-results").hidden = visible.length > 0;
  $("products").innerHTML = visible.map(p => '<article class="product">' + visual(p,true) + '<div class="product-content"><span class="product-category">' + categoryName(p) + '</span><h3>' + p.name + '</h3><p class="product-desc">' + p.description + '</p><span class="taste-tag">' + p.taste + '</span><div class="product-meta"><strong class="price">' + money(p.price) + '</strong><span class="unit">per can</span></div><div class="product-actions"><button class="btn" data-add="' + p.id + '">Shop now · +</button><button class="details-btn" data-detail="' + p.id + '" aria-label="' + p.name + ' benefits and details">Benefits</button></div></div></article>').join("");
  document.querySelectorAll("[data-filter]").forEach(b => {
    b.classList.toggle("active", b.dataset.filter === filter);
    b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
  });
}

function setFilter(next) {
  filter = next;
  renderProducts();
}

function cartQuantity() {
  return Object.values(cart).reduce((n,q) => n+q,0);
}

function welcomeEligible() {
  return Boolean(server && account?.welcome_eligible);
}

function welcomeReady() {
  return welcomeEligible() && cartQuantity() >= 6;
}

function cheapestProduct() {
  return Object.keys(cart).map(id => byId[id]).sort((a,b) => a.price-b.price)[0];
}

function couponDiscount(code, subtotal) {
  if (!code) return 0;
  if (code === "WELCOME6") {
    if (!welcomeEligible()) throw new Error("The welcome offer is for a customer's first order only.");
    if (cartQuantity() < 6) throw new Error("Add at least 6 cans: the lowest-priced can is free.");
    return cheapestProduct().price;
  }
  if (code === "DAYPACK10") {
    if (subtotal < 499) throw new Error("DAYPACK10 requires a subtotal of ₹499 or more.");
    return Math.min(Math.floor(subtotal / 10),200);
  }
  if (code === "MIX50") {
    if (subtotal < 799) throw new Error("MIX50 requires a subtotal of ₹799 or more.");
    return 50;
  }
  if (code.startsWith("ECO-") && server) {
    const reward = ecoRewards.get(code);
    if (!account || !reward || !reward.active || new Date(reward.expires).getTime() <= Date.now()) throw new Error("Sign in and choose an available ReCreate coupon.");
    if (reward.free_can) {
      if (Object.values(cart).reduce((n,q) => n+q,0) < 6) throw new Error("Add 6 or more cans: the lowest-priced can is free.");
      return Math.min(...Object.keys(cart).map(id => byId[id].price));
    }
    if (subtotal < 499) throw new Error("Eco discount requires a subtotal of ₹499 or more.");
    return Math.min(Math.floor(subtotal * reward.percent / 100),reward.cap);
  }
  throw new Error("This coupon is not available.");
}

function subtotalOf(items) {
  return Object.entries(items).reduce((total,[id,qty]) => total + byId[id].price * qty,0);
}

function totals() {
  const subtotal = subtotalOf(cart);
  const shipping = subtotal === 0 || subtotal >= 999 ? 0 : 49;
  let discount = 0;
  let code = coupon || (welcomeReady() ? "WELCOME6" : "");
  try {
    discount = couponDiscount(code,subtotal);
  } catch(error) {
    coupon = "";
    write(couponKey,"");
    couponMessage(error.message,true);
    code = welcomeReady() ? "WELCOME6" : "";
    discount = couponDiscount(code,subtotal);
  }
  return {subtotal,shipping,discount,code,total:subtotal+shipping-discount};
}

function couponMessage(message, isError = false) {
  $("coupon-status").textContent = message;
  $("coupon-status").classList.toggle("error",isError);
}

function applyCoupon(raw) {
  const code = String(raw || "").trim().toUpperCase();
  if (!code) {
    couponMessage("Enter a coupon code.",true);
    return;
  }
  try {
    const discount = couponDiscount(code,subtotalOf(cart));
    coupon = code === "WELCOME6" ? "" : code;
    write(couponKey,coupon);
    $("coupon-input").value = code === "WELCOME6" ? "" : code;
    couponMessage(code === "WELCOME6" ? "" : code + " applied. You saved " + money(discount) + ".");
    renderCart();
  } catch(error) {
    couponMessage(error.message,true);
  }
}

function renderWelcome(t) {
  const message = $("welcome-message");
  const button = $("welcome-use");
  button.hidden = true;
  if (!server) {
    message.textContent = "Start the Django server to check the first-order offer.";
  } else if (!account) {
    message.textContent = "Sign in to check your first-order eligibility. Choose any 6 cans.";
    button.hidden = false;
    button.textContent = "Sign in to check";
  } else if (!welcomeEligible()) {
    message.textContent = "Welcome offer is only for the first order. Explore your ReCreate rewards for repeat purchases.";
  } else if (cartQuantity() < 6) {
    message.textContent = "Add " + (6-cartQuantity()) + " more can(s) to unlock your free can.";
  } else if (t.code === "WELCOME6") {
    message.textContent = cheapestProduct().name + " is free! You save " + money(t.discount) + ". Applied automatically.";
  } else {
    message.textContent = "Welcome offer available: get " + cheapestProduct().name + " free (" + money(cheapestProduct().price) + "). Replaces your current coupon.";
    button.hidden = false;
    button.textContent = "Use welcome offer";
  }
}

function renderCart() {
  const entries = Object.entries(cart);
  $("count").textContent = entries.reduce((sum,[,q]) => sum + q,0);
  const t = totals();
  $("subtotal").textContent = money(t.subtotal);
  $("delivery").textContent = t.shipping ? money(t.shipping) : "Free";
  $("discount").textContent = t.discount ? "−" + money(t.discount) : money(0);
  $("cart-discount-label").textContent = t.code === "WELCOME6" ? "Welcome gift · free can" : ecoRewards.get(t.code)?.free_can ? "ReCreate gift · free can" : "Coupon discount";
  renderWelcome(t);
  $("remove-coupon").hidden = !coupon;
  if (coupon) {
    $("coupon-input").value = coupon;
    couponMessage(coupon + " applied. You saved " + money(t.discount) + ".");
  }
  $("total").textContent = money(t.total);
  $("checkout").disabled = !entries.length;
  $("cart-items").innerHTML = entries.length ? entries.map(([id,q]) => {
    const p = byId[id];
    return '<div class="cart-row">' + visual(p) + '<div><h3>' + p.name + '</h3><p>' + money(p.price) + ' / can</p><div class="qty"><button data-minus="' + id + '" aria-label="Decrease ' + p.name + '">−</button><span>' + q + '</span><button data-plus="' + id + '" aria-label="Increase ' + p.name + '">+</button></div></div><div><strong>' + money(p.price*q) + '</strong><br><button class="remove" data-remove="' + id + '">Remove</button></div></div>';
  }).join("") : '<div class="empty"><h3>Your bag is empty</h3><p>Find your next favourite flavour.</p><button data-start-shop class="btn">Browse drinks</button></div>';
}

function change(id, step) {
  if (!byId[id]) return;
  const qty = Math.min(99,(cart[id] || 0) + step);
  if (qty <= 0) delete cart[id];
  else cart[id] = qty;
  write(cartKey,cart);
  renderCart();
}

function showDetails(id) {
  const p = byId[id];
  if (!p) return;
  const note = p.category === "protein" ? "Concept product. Protein grams, ingredients, allergens and nutrition have not been verified." : "Original Figma sparkling-water concept; it is not a protein drink or a serving of fruit.";
  $("product-detail").innerHTML = '<div class="detail-layout">' + visual(p) + '<div><span class="product-category">' + categoryName(p) + '</span><h3>' + p.name + '</h3><p>' + p.description + '</p><strong class="price">' + money(p.price) + '</strong> <span class="unit">per can</span><p><strong>Flavour & benefit notes</strong></p><div class="detail-tags"><span>' + p.taste + '</span><span>' + p.occasion + '</span></div><p>' + p.benefit + '</p><p>' + note + '</p><button class="btn full" data-add="' + id + '" data-open-bag>Shop now · Add to cart</button></div></div>';
  showDialog("product-dialog");
}

function csrf() {
  const cookie = document.cookie.split("; ").find(v => v.startsWith("csrftoken="));
  return cookie ? decodeURIComponent(cookie.split("=")[1]) : "";
}

async function api(path, body) {
  const options = {credentials:"same-origin",headers:{"Accept":"application/json"}};
  if (body !== undefined) {
    options.method = "POST";
    options.headers["Content-Type"] = "application/json";
    options.headers["X-CSRFToken"] = csrf();
    options.body = JSON.stringify(body);
  }
  const response = await fetch("/api/" + path + "/",options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Please try again.");
  return data;
}

function updateAccount() {
  $("account-label").textContent = account ? "My account" : "Login";
  renderCart();
  refreshRecreate();
}

function displayName(user) {
  return user.name || user.username || "Demo Customer";
}

function persistDemoAccount(user) {
  write("daypack-demo-profile",user);
  if (user) {
    const records = read("daypack-demo-accounts-v2",{});
    records[user.username] = user;
    write("daypack-demo-accounts-v2",records);
  }
}

function finishAuth(user) {
  account = user;
  if (!server) persistDemoAccount(account);
  updateAccount();
  toast("Welcome, " + displayName(account) + "!");
  if (pendingCheckout) {
    pendingCheckout = false;
    openCheckout();
  } else accountForm();
}

function profileInputs(user, checkout = false) {
  const name = checkout ? "recipient" : "name";
  return '<div class="form-grid"><label>Full name<input name="' + name + '" required minlength="2" maxlength="80" value="' + escapeHTML(user.name || "") + '" placeholder="Demo Customer"></label><label>Mobile number (+91)<input name="phone" required pattern="[0-9]{10}" maxlength="10" inputmode="numeric" value="' + escapeHTML(user.phone || "") + '" placeholder="9999999999"></label><label class="span-two">House / flat / street<input name="address" maxlength="250" value="' + escapeHTML(user.address || "") + '" placeholder="123 Example Street"></label><label>City<input name="city" maxlength="80" value="' + escapeHTML(user.city || "") + '" placeholder="Raipur"></label><label>State<input name="state" maxlength="80" value="' + escapeHTML(user.state || "") + '" placeholder="Chhattisgarh"></label><label>PIN code<input name="pin" pattern="[0-9]{6}" maxlength="6" inputmode="numeric" value="' + escapeHTML(user.pin || "") + '" placeholder="492001"></label><label>Landmark (optional)<input name="landmark" maxlength="120" value="' + escapeHTML(user.landmark || "") + '" placeholder="Example park"></label></div>';
}

function normalizeProfile(values, allowEmptyAddress = false) {
  const profile = {};
  const limits = {name:80,phone:10,address:250,city:80,state:80,pin:6,landmark:120};
  Object.keys(limits).forEach(key => {
    profile[key] = String(key === "name" ? (values.recipient || values.name || "") : (values[key] || "")).trim();
    if (profile[key].length > limits[key]) throw new Error("Check your delivery details.");
  });
  if (profile.name.length < 2) throw new Error("Enter your full name.");
  if (!/^[0-9]{10}$/.test(profile.phone)) throw new Error("Enter a 10-digit mobile number.");
  const hasAddress = ["city","state","address","pin","landmark"].some(key => profile[key]);
  if (!allowEmptyAddress || hasAddress) {
    if (!profile.address || !profile.city || !profile.state) throw new Error("Complete address, city and state.");
    if (!/^[0-9]{6}$/.test(profile.pin)) throw new Error("Enter a valid 6-digit PIN code.");
  }
  return profile;
}

function profileForm() {
  $("account-title").textContent = "Edit profile & address";
  $("account-content").innerHTML = '<p class="notice">Save fictional contact and delivery details to autofill future orders. ' + (server ? "Saved in the local Django database." : "Saved in this browser only.") + '</p><form id="profile-form" class="account-form">' + profileInputs(account) + '<button class="btn red full" type="submit">Save profile</button><button class="btn outline full" type="button" data-profile-back>Back to account</button><p class="form-error" role="alert"></p></form>';
  $("profile-form").addEventListener("submit",async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const error = form.querySelector(".form-error");
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    try {
      const profile = normalizeProfile(Object.fromEntries(new FormData(form)),true);
      if (server) account = (await api("profile",profile)).user;
      else {
        account = {...account,...profile};
        persistDemoAccount(account);
      }
      accountForm();
      toast("Profile and delivery details saved.");
    } catch(e) {error.textContent = e.message;}
    finally {submit.disabled = false;}
  });
}

function otpForm() {
  $("account-content").innerHTML = '<p class="notice">SMS verification is not connected. A six-digit test code is displayed on screen. Use fictional details only.</p><form id="otp-request-form" class="account-form"><label>Full name<input name="name" required minlength="2" maxlength="80" autocomplete="off" placeholder="Demo Customer"></label><label>Mobile number (+91)<input name="phone" required pattern="[0-9]{10}" maxlength="10" inputmode="numeric" autocomplete="off" placeholder="9999999999"></label><button type="submit" class="btn red full">Get verification code</button><p class="form-error" role="alert"></p></form>' + (server ? '<button class="btn outline full" type="button" data-auth-tab="login">Use username & password instead</button>' : '');
  $("otp-request-form").addEventListener("submit",async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const error = form.querySelector(".form-error");
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    const values = Object.fromEntries(new FormData(form));
    try {
      values.name = values.name.trim();
      if (values.name.length < 2 || !/^[0-9]{10}$/.test(values.phone)) throw new Error("Enter a valid name and 10-digit demo mobile.");
      let code;
      if (server) code = (await api("otp/request",values)).demo_code;
      else {
        const random = new Uint32Array(1);
        crypto.getRandomValues(random);
        code = String(random[0] % 1000000).padStart(6,"0");
      }
      demoChallenge = {...values,code,expires:Date.now()+300000,attempts:0};
      otpVerifyForm();
    } catch(e) {error.textContent=e.message;}
    finally {submit.disabled=false;}
  });
}

function otpVerifyForm() {
  $("account-title").textContent = "Verify mobile number";
  $("account-content").innerHTML = '<div class="demo-otp"><b>Your test OTP</b><code id="demo-otp">' + escapeHTML(demoChallenge.code) + '</code><small>For testing only · Valid for 5 minutes · No SMS sent</small></div><form id="otp-verify-form" class="account-form" style="margin-top:15px"><label>Enter six-digit code<input name="code" required pattern="[0-9]{6}" maxlength="6" inputmode="numeric" autocomplete="off" placeholder="000000"></label><button class="btn red full" type="submit">Verify and continue</button><button class="btn outline full" type="button" data-auth-tab="otp">Change number / request again</button><p class="form-error" role="alert"></p></form>';
  $("otp-verify-form").addEventListener("submit",async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const error = form.querySelector(".form-error");
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    try {
      const code = new FormData(form).get("code");
      if (!demoChallenge || Date.now() > demoChallenge.expires || demoChallenge.attempts >= 5) throw new Error("Code expired or locked. Request another.");
      demoChallenge.attempts++;
      let user;
      if (server) user = (await api("otp/verify",{code})).user;
      else {
        if (code !== demoChallenge.code) throw new Error("Incorrect demo code.");
        const username = "demo_mobile_" + demoChallenge.phone;
        const prior = read("daypack-demo-accounts-v2",{})[username];
        user = prior || {username,name:demoChallenge.name,phone:demoChallenge.phone};
      }
      demoChallenge = null;
      finishAuth(user);
    } catch(e) {error.textContent=e.message;}
    finally {submit.disabled=false;}
  });
}

function accountForm(tab = "otp") {
  $("account-title").textContent = "Welcome to DayPack";
  const content = $("account-content");
  if (account) {
    $("account-title").textContent = "Your account";
    const address = [account.address,account.landmark,account.city,account.state,account.pin].filter(Boolean).join(", ");
    content.innerHTML = '<div class="notice account-meta"><p>Signed in as <strong>' + escapeHTML(displayName(account)) + '</strong></p><p>Mobile: ' + escapeHTML(account.phone || "Not saved") + '</p><p>Delivery: ' + escapeHTML(address || "No saved address") + '</p></div><div class="account-actions"><button class="btn red full" data-edit-profile>Edit profile & address</button><button class="btn full" data-view-orders>My orders</button><button class="btn outline full" data-eco-dashboard>My ReCreate rewards</button><button class="btn outline full" data-logout>Sign out</button></div>';
    return;
  }
  if (!server || tab === "otp") {
    otpForm();
    return;
  }
  content.innerHTML = '<div class="account-switch"><button data-auth-tab="login" class="' + (tab==="login"?"active":"") + '">Login</button><button data-auth-tab="register" class="' + (tab==="register"?"active":"") + '">Register</button><button data-auth-tab="otp">Mobile OTP</button></div><form id="auth-form" class="account-form" data-tab="' + tab + '">' + (tab==="register"?'<label>Full name<input name="name" required minlength="2" maxlength="80"></label><label>Mobile number (+91)<input name="phone" required pattern="[0-9]{10}" maxlength="10" inputmode="numeric"></label>':"") + '<label>Username<input name="username" required minlength="3" maxlength="150" autocomplete="username"></label>' + (tab==="register"?'<label>Email (optional)<input name="email" type="email" autocomplete="email" maxlength="254"></label>':"") + '<label>Password<input name="password" type="password" required autocomplete="' + (tab==="register"?"new-password":"current-password") + '"></label><button class="btn red full" type="submit">' + (tab==="register"?"Create account":"Sign in") + '</button><p class="form-error" role="alert"></p></form>';
  $("auth-form").addEventListener("submit",async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    try {
      finishAuth((await api(form.dataset.tab,Object.fromEntries(new FormData(form)))).user);
    } catch(e) {form.querySelector(".form-error").textContent=e.message;}
    finally {submit.disabled=false;}
  });
}

function showAccount() {
  accountForm();
  showDialog("account-dialog");
}

function showSuccess(order) {
  const count = order.items.reduce((n,item) => n+Number(item.qty),0);
  const payment = order.payment === "paytm" ? "Paytm / UPI · unpaid" : "Cash on delivery";
  $("success-details").innerHTML = '<div><span>Order number</span><strong>' + escapeHTML(order.order_id) + '</strong></div><div><span>Items</span><strong>' + count + ' can' + (count===1?"":"s") + '</strong></div>' + (order.discount ? '<div class="saving-line"><span>' + (order.coupon === "WELCOME6" ? "Welcome free can" : "Coupon savings") + '</span><strong>−' + money(order.discount) + '</strong></div>' : '') + '<div><span>Payment method</span><strong>' + payment + '</strong></div><div class="receipt-total"><span>Order total</span><strong>' + money(order.total) + '</strong></div>';
  $("success-payment-note").textContent = (server ? "Order saved to your account. " : "Order saved in this browser. ") + (order.payment === "paytm" ? "Online payment is not connected; no money was collected. " : "No money was collected. ") + "No delivery has been scheduled.";
  showDialog("success-dialog");
}

function openCheckout() {
  if (!Object.keys(cart).length) return;
  if (!account) {
    pendingCheckout = true;
    showAccount();
    return;
  }
  const form = $("checkout-form");
  form.elements.recipient.value = account.name || "";
  for (const key of ["phone","address","city","state","pin","landmark"]) form.elements[key].value = account[key] || "";
  form.elements.save_address.checked = false;
  const t = totals();
  $("checkout-subtotal").textContent = money(t.subtotal);
  $("checkout-discount").textContent = t.discount ? "−" + money(t.discount) : money(0);
  $("checkout-coupon-label").textContent = t.code === "WELCOME6" ? "Welcome gift · free can" : t.code ? "Coupon (" + t.code + ")" : "Coupon discount";
  $("checkout-shipping").textContent = t.shipping ? money(t.shipping) : "Free";
  $("checkout-total").textContent = money(t.total);
  $("checkout-error").textContent = "";
  showDialog("checkout-dialog");
}

async function showOrders() {
  if (!account) {
    showAccount();
    return;
  }
  $("orders-content").innerHTML = "<p>Loading orders…</p>";
  showDialog("orders-dialog");
  try {
    const orders = server ? (await api("orders")).orders : read("daypack-demo-orders",[]).filter(o => o.username === account.username);
    $("orders-content").innerHTML = orders.length ? orders.map(o => '<article class="order"><h3>Order ' + escapeHTML(o.order_id) + '</h3><p class="order-status">' + (o.status === "delivered" ? "Delivered · Eligible for ReCreate" : "Order saved · Unpaid") + '</p><p>' + escapeHTML(o.created_at) + ' · ' + escapeHTML(o.status === "delivered" ? "Delivery marked complete" : o.payment === "paytm" ? "Paytm / UPI · payment pending" : "Cash on delivery · not dispatched") + '</p><p>' + o.items.map(item => escapeHTML(item.name) + ' × ' + Number(item.qty)).join(", ") + '</p>' + (o.coupon ? '<p class="saving-line">Coupon ' + escapeHTML(o.coupon) + ' · Saved ' + money(o.discount) + '</p>' : '') + (o.address ? '<p>Delivery: ' + escapeHTML([o.recipient,o.address,o.landmark,o.city,o.state,o.pin].filter(Boolean).join(", ")) + ' · ' + escapeHTML(o.phone || "") + '</p>' : '') + '<p><strong>' + money(o.total) + '</strong></p></article>').join("") : '<div class="empty"><h3>No orders yet</h3><p>Your saved orders will appear here.</p><button data-start-shop class="btn">Start shopping</button></div>';
  } catch(e) {
    $("orders-content").textContent = e.message;
  }
}

$("checkout-form").addEventListener("submit",async event => {
  event.preventDefault();
  if (!account || !Object.keys(cart).length) return;
  const form = event.currentTarget;
  const submit = $("place-order");
  submit.disabled = true;
  $("checkout-error").textContent = "";
  const values = Object.fromEntries(new FormData(form));
  try {
    const t = totals();
    const profile = normalizeProfile(values);
    const payload = {...values,...profile,recipient:profile.name,cart,coupon:t.code,save_address:form.elements.save_address.checked};
    let result;
    if (server) {
      result = (await api("checkout",payload)).order;
    } else {
      result = {order_id:"DP-" + Date.now().toString(36).toUpperCase(),username:account.username,created_at:new Date().toLocaleDateString("en-IN"),payment:values.payment,status:"order_saved",subtotal:t.subtotal,shipping:t.shipping,total:t.total,coupon,discount:t.discount,recipient:profile.name,...profile,items:Object.entries(cart).map(([id,qty]) => ({name:byId[id].name,qty}))};
      const saved = read("daypack-demo-orders",[]);
      localStorage.setItem("daypack-demo-orders",JSON.stringify([result,...saved].slice(0,50)));
    }
    if (payload.save_address) {
      account = {...account,...profile};
      if (!server) persistDemoAccount(account);
    }
    if (server) account = {...account,welcome_eligible:false};
    cart = {};
    coupon = "";
    write(couponKey,"");
    $("coupon-input").value = "";
    couponMessage("");
    write(cartKey,cart);
    renderCart();
    form.reset();
    showSuccess(result);
    refreshRecreate();
  } catch(e) {
    $("checkout-error").textContent = e.message;
  } finally {
    submit.disabled = false;
  }
});

$("search").addEventListener("input",event => {
  query = event.target.value.trim();
  renderProducts();
});

$("sort").addEventListener("change",event => {
  sort = event.target.value;
  renderProducts();
});

$("reset-filters").addEventListener("click",() => {
  query = "";
  $("search").value = "";
  setFilter("all");
});

$("open-cart").addEventListener("click",() => showDialog("cart-dialog"));
$("footer-cart").addEventListener("click",() => showDialog("cart-dialog"));
$("account").addEventListener("click",showAccount);
$("footer-login").addEventListener("click",showAccount);
$("footer-orders").addEventListener("click",showOrders);
$("checkout").addEventListener("click",openCheckout);
$("account-dialog").addEventListener("close",() => {
  if (!$("checkout-dialog").open) pendingCheckout = false;
});

document.addEventListener("click",async event => {
  const b = event.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if ("close" in d) b.closest("dialog").close();
  if (d.filter) setFilter(d.filter);
  if (d.filterLink) {
    query = "";
    $("search").value = "";
    setFilter(d.filterLink);
    $("shop").scrollIntoView({behavior:"smooth"});
  }
  if (d.detail) showDetails(d.detail);
  if (d.add) {
    change(d.add,1);
    if ("openBag" in d) showDialog("cart-dialog");
    else {
      toast(byId[d.add].name + " added to cart");
      if (b.closest("#finder-dialog")) {
        b.textContent = "Added · " + cart[d.add] + " in bag";
      }
    }
  }
  if (d.plus || d.minus || d.remove) {
    const id = d.plus || d.minus || d.remove;
    change(id,d.plus?1:d.minus?-1:-99);
    const next = $("cart-items").querySelector("[data-plus='"+id+"']") || $("cart-items").querySelector("button");
    next?.focus();
  }
  if ("startShop" in d) {
    b.closest("dialog")?.close();
    $("shop").scrollIntoView({behavior:reduceMotion.matches?"auto":"smooth"});
  }
  if (d.authTab) accountForm(d.authTab);
  if ("editProfile" in d) profileForm();
  if ("profileBack" in d) accountForm();
  if (d.coupon) applyCoupon(d.coupon);
  if (d.packPlus || d.packMinus) {
    const id = d.packPlus || d.packMinus;
    if (d.packPlus && packCount() < packSize) pack[id] = (pack[id] || 0)+1;
    if (d.packMinus && pack[id]) {
      pack[id]--;
      if (!pack[id]) delete pack[id];
    }
    renderPack();
    $("pack-products").querySelector("[data-pack-" + (d.packPlus?"plus":"minus") + "='" + id + "']")?.focus();
  }
  if ("buildMatches" in d) openBuilder(true);
  if ("viewOrders" in d) showOrders();
  if ("logout" in d) {
    try {
      if (server) await api("logout",{});
      else write("daypack-demo-profile",null);
      account = null;
      ecoRewards.clear();
      if (coupon.startsWith("ECO-")) {coupon = ""; write(couponKey,""); $("coupon-input").value = ""; couponMessage(""); renderCart();}
      updateAccount();
      accountForm();
      toast("Signed out.");
    } catch(e) {toast(e.message);}
  }
});

async function init() {
  const storedCart = read(cartKey,{});
  cart = Object.fromEntries(Object.entries(storedCart).filter(([id,qty]) => byId[id] && Number.isInteger(qty) && qty>0 && qty<=99));
  const savedCoupon = String(read(couponKey,"") || "");
  coupon = savedCoupon.startsWith("ECO-") || savedCoupon === "WELCOME6" ? "" : savedCoupon;
  renderProducts();
  renderCart();
  if (server) {
    try {
      account = (await api("session")).user;
    } catch {
      toast("Could not connect to the account service. Refresh to retry.");
    }
  } else {
    account = read("daypack-demo-profile",null);
  }
  updateAccount();
  if (savedCoupon.startsWith("ECO-")) {await refreshRecreate(); if (ecoRewards.has(savedCoupon)) applyCoupon(savedCoupon);}
  const art = new Image();
  art.onload = () => {
    proteinArt = true;
    renderProducts();
    renderCart();
    if ($("builder-dialog").open) renderPack();
  };
  art.src = "assets/protein-concepts.png";
}

$("coupon-form").addEventListener("submit",event => {
  event.preventDefault();
  applyCoupon($("coupon-input").value);
});

$("remove-coupon").addEventListener("click",() => {
  coupon = "";
  write(couponKey,"");
  $("coupon-input").value = "";
  couponMessage("Coupon removed.");
  renderCart();
});

$("open-finder").addEventListener("click",() => showDialog("finder-dialog"));
$("finder-form").addEventListener("submit",event => {
  event.preventDefault();
  const chosen = Object.fromEntries(new FormData(event.currentTarget));
  const budget = Number(chosen.budget);
  matches = products.filter(p => p.price <= budget && (chosen.category === "all" || p.category === chosen.category) && (chosen.taste === "any" || tasteGroups[chosen.taste].includes(p.id))).sort((a,b) => a.price-b.price);
  $("finder-results").innerHTML = matches.length ? '<h3 class="match-title">' + matches.length + ' matching flavour' + (matches.length===1?"":"s") + '</h3><p class="fine" style="text-align:left">Matches ' + escapeHTML(tasteLabels[chosen.taste]) + ' · ' + money(budget) + ' or less per can.</p>' + matches.map(p => '<article class="match-card">' + visual(p) + '<div><h3>' + p.name + '</h3><p>' + (chosen.taste === "any" ? "Within your budget and chosen collection." : tasteLabels[chosen.taste] + " profile; fits your collection and budget.") + '</p><strong>' + money(p.price) + '</strong></div><button class="btn" data-add="' + p.id + '">Add to cart</button></article>').join("") + '<button class="btn red full" data-build-matches>Build a pack from these matches</button>' : '<div class="empty"><h3>No exact matches</h3><p>Try another taste, collection or price limit.</p></div>';
});

function packCount() {
  return Object.values(pack).reduce((sum,q) => sum+q,0);
}

function packBudget() {
  const raw = $("pack-budget").value;
  if (raw === "") return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount > 0 && amount <= 10000 ? amount : 0;
}

function renderPack() {
  const count = packCount();
  const total = subtotalOf(pack);
  const budget = packBudget();
  const over = budget !== null && total > budget;
  $("pack-count").textContent = count + " / " + packSize + " cans selected";
  $("pack-remaining").textContent = count === packSize ? "Pack is complete" : (packSize-count) + " slots left";
  $("pack-progress").max = packSize;
  $("pack-progress").value = count;
  $("pack-total").textContent = money(total);
  $("pack-message").textContent = budget === 0 ? "Enter a budget between ₹1 and ₹10,000." : over ? "Over your budget by " + money(total-budget) : budget !== null ? money(budget-total) + " budget remaining" : count === packSize ? "Your pack is ready to add." : "Choose more flavours to complete your pack.";
  $("pack-message").classList.toggle("error",over || budget === 0);
  $("pack-add").disabled = count !== packSize || over || budget === 0 || ! $("pack-budget").validity.valid;
  $("pack-products").innerHTML = products.map(p => '<article class="pack-product">' + visual(p) + '<div><h3>' + p.name + '</h3><p>' + money(p.price) + '</p></div><div class="qty"><button aria-label="Remove ' + p.name + ' from pack" data-pack-minus="' + p.id + '" ' + (pack[p.id]?"":"disabled") + '>−</button><span>' + (pack[p.id] || 0) + '</span><button aria-label="Add ' + p.name + ' to pack" data-pack-plus="' + p.id + '" ' + (count>=packSize?"disabled":"") + '>+</button></div></article>').join("");
}

function openBuilder(fromMatches = false) {
  if (fromMatches && matches.length) {
    pack = {};
    for (let i=0;i<packSize;i++) {
      const id = matches[i % matches.length].id;
      pack[id] = (pack[id] || 0)+1;
    }
  }
  renderPack();
  showDialog("builder-dialog");
}

$("open-builder").addEventListener("click",() => openBuilder());
$("pack-size").addEventListener("change",event => {
  const next = Number(event.target.value);
  if (packCount() > next) {
    event.target.value = String(packSize);
    toast("Remove cans before choosing a smaller pack.");
    return;
  }
  packSize = next;
  renderPack();
});
$("pack-budget").addEventListener("input",renderPack);
$("pack-reset").addEventListener("click",() => {
  pack = {};
  renderPack();
});
$("pack-add").addEventListener("click",() => {
  const budget = packBudget();
  if (packCount() !== packSize || (budget !== null && (budget === 0 || subtotalOf(pack) > budget))) return;
  if (Object.entries(pack).some(([id,q]) => (cart[id] || 0)+q > 99)) {
    toast("Your cart already has too many cans of this flavour.");
    return;
  }
  Object.entries(pack).forEach(([id,q]) => cart[id] = (cart[id] || 0)+q);
  write(cartKey,cart);
  renderCart();
  toast(packSize + "-can custom pack added.");
  pack = {};
  renderPack();
  showDialog("cart-dialog");
});

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const heroSlides = [
  {image:"assets/hero-hold.png",alt:"Hand holding a chilled orange DayPack protein packaging concept",label:"A new take on refreshment.",sub:"Protein packaging concept",kicker:"DAYPACK PROTEIN COLLECTION",title:"Grab your<br><em>kind</em> of day.",description:"Twenty vibrant flavours, from bright sparkling waters to smooth protein drink concepts. Discover your favourites, mix a pack and make every sip your own."},
  {image:"assets/hero.gif",alt:"Original DayPack sparkling water campaign",label:"Fresh, bright and bubbly.",sub:"Original sparkling collection",kicker:"THE ORIGINAL COLLECTION",title:"Make every<br><em>sip</em> count.",description:"Lemon Lime, Mango, Black Cherry and Blood Orange. Four familiar sparkling flavours for a refreshing break."},
  {image:"assets/protein-flavours.png",alt:"Eight new pastel DayPack protein drink packaging concepts",label:"More ways to mix it up.",sub:"Explore the new protein flavours",kicker:"NEW FLAVOUR COLLECTION",title:"Your pack.<br><em>Your</em> rules.",description:"From peach and raspberry to salted caramel and pistachio, discover sixteen protein drink concepts and build a pack within your budget."}
];
let heroSlide = 0;
let heroTimer;
let heroPaused = reduceMotion.matches;
const heroPhoto = $("hero-photo");
const heroFrame = $("hero-photo-frame");
const heroVisual = $("hero-visual");
function chooseHero(index) {
  heroSlide = (index+heroSlides.length)%heroSlides.length;
  const slide=heroSlides[heroSlide];
  heroPhoto.src=slide.image;
  heroPhoto.alt=slide.alt;
  heroVisual.dataset.slide=String(heroSlide);
  $("hero-kicker").textContent=slide.kicker;
  $("hero-title").innerHTML=slide.title;
  $("hero-description").textContent=slide.description;
  $("hero-photo-label").textContent=slide.label;
  $("hero-photo-subtitle").textContent=slide.sub;
  heroFrame.classList.remove("hero-enter");
  void heroFrame.offsetWidth;
  heroFrame.classList.add("hero-enter");
  document.querySelectorAll("[data-hero-slide]").forEach((b,i)=>{
    b.classList.toggle("active",i===heroSlide);
    b.setAttribute("aria-pressed",String(i===heroSlide));
  });
}
function updateHeroTimer() {
  clearInterval(heroTimer);
  $("hero-pause").textContent=heroPaused?"▶":"Ⅱ";
  $("hero-pause").setAttribute("aria-label",heroPaused?"Play slideshow":"Pause slideshow");
  if(!heroPaused) heroTimer=setInterval(()=>chooseHero(heroSlide+1),8500);
}
function navigateHero(index) {
  chooseHero(index);
  heroPaused=true;
  updateHeroTimer();
}
$("hero-prev").addEventListener("click",()=>navigateHero(heroSlide-1));
$("hero-next").addEventListener("click",()=>navigateHero(heroSlide+1));
document.querySelectorAll("[data-hero-slide]").forEach(b=>b.addEventListener("click",()=>navigateHero(Number(b.dataset.heroSlide))));
$("hero-pause").addEventListener("click",()=>{heroPaused=!heroPaused;updateHeroTimer();});
heroVisual.addEventListener("pointermove",event=>{
  if(reduceMotion.matches || event.pointerType==="touch") return;
  const rect=heroVisual.getBoundingClientRect();
  const x=(event.clientX-rect.left)/rect.width-.5;
  const y=(event.clientY-rect.top)/rect.height-.5;
  heroVisual.style.setProperty("--tilt-x",(-y*5)+"deg");
  heroVisual.style.setProperty("--tilt-y",(x*7)+"deg");
  heroVisual.style.setProperty("--move-x",(x*10)+"px");
  heroVisual.style.setProperty("--move-y",(y*8)+"px");
});
heroVisual.addEventListener("pointerleave",()=>{
  ["--tilt-x","--tilt-y","--move-x","--move-y"].forEach(p=>heroVisual.style.removeProperty(p));
});
reduceMotion.addEventListener("change",()=>{heroPaused=reduceMotion.matches;updateHeroTimer();});
updateHeroTimer();

function ecoRewardLabel(s) {
  if (s.free_can) return "Buy 5, get 1 free";
  return s.percent ? s.percent + "% OFF · Up to " + money(s.cap) : "No coupon earned";
}

function renderEcoEntry(s) {
  const score = s.score !== null ? '<div class="eco-score">' + s.score + '/100</div>' + (s.status === "pending" ? '<p>Provisional review score</p>' : '') + '<p>' + Object.entries(s.scores).map(([k,v]) => escapeHTML(k.charAt(0).toUpperCase()+k.slice(1)) + ': ' + Number(v)).join(' · ') + '</p>' : '';
  const feedback = s.feedback ? '<p>' + escapeHTML(s.feedback) + '</p>' : '';
  const reward = s.coupon ? '<p><strong>' + ecoRewardLabel(s) + '</strong> · ' + (s.redeemed ? 'Used' : s.active ? 'Expires ' + escapeHTML(new Date(s.expires).toLocaleDateString("en-IN")) : 'Expired') + '</p>' + (s.active ? '<div class="eco-code"><code>' + escapeHTML(s.coupon) + '</code><button type="button" data-eco-code="' + escapeHTML(s.coupon) + '">Use coupon</button></div>' : '') : s.status === "approved" ? '<p>No reward earned for this score.</p>' : '';
  return '<article class="eco-entry"><img src="' + escapeHTML(s.image) + '" alt="Your creation" loading="lazy"><div><span class="eco-status ' + escapeHTML(s.status) + '">' + escapeHTML(s.status) + '</span><h4>' + escapeHTML(s.title) + '</h4><p>' + s.cans + ' cans · ' + escapeHTML(s.created) + '</p>' + (s.status === "pending" ? '<p>Waiting for review. Cans reserved.</p>' : '') + score + feedback + (s.ai_review ? '<p>AI advisory review recorded; final score subject to admin approval.</p>' : '') + reward + '</div></article>';
}

function renderTierSelection() {
  document.querySelectorAll("[data-eco-tier]").forEach(button => {
    const key = button.dataset.ecoTier;
    const matches = [...ecoRewards.values()].some(s => key === "free" ? s.free_can : s.percent === Number(key));
    button.setAttribute("aria-pressed",String(key === selectedEcoTier));
    button.querySelector(".eco-tier-state").textContent = matches ? "Reward unlocked →" : "View reward →";
  });
  const panel = $("eco-tier-detail");
  if (!selectedEcoTier) { panel.hidden = true; return; }
  panel.hidden = false;
  const tier = ecoTiers[selectedEcoTier];
  const matching = [...ecoRewards.values()].find(s => selectedEcoTier === "free" ? s.free_can : s.percent === Number(selectedEcoTier));
  const available = ecoData?.available || 0;
  const previous = ecoData?.submissions?.find(s => s.coupon && (selectedEcoTier === "free" ? s.free_can : s.percent === Number(selectedEcoTier)));
  let status = previous?.redeemed ? "Used · Earn another reward" : previous?.coupon && !previous.active ? "Expired · Earn another reward" : "Locked · Complete a creation";
  let detail = "Reuse " + tier.cans + " or more delivered cans and earn a minimum review score of " + tier.score + "/100.";
  let action = "";
  if (matching) {
    status = "Unlocked · Ready to use";
    detail = ecoRewardLabel(matching) + ". This coupon is valid until " + new Date(matching.expires).toLocaleDateString("en-IN") + ".";
    action = '<button type="button" class="btn eco-btn" data-eco-code="' + escapeHTML(matching.coupon) + '">Use reward</button>';
  } else if (!server) {
    status = "Server required";
    detail += " Open this website from the Django server to earn and use rewards.";
  } else if (!account) {
    action = '<button type="button" class="btn eco-btn" data-eco-login>Sign in</button>';
  } else if (available >= tier.cans) {
    action = '<button type="button" class="btn eco-btn" data-eco-tier-submit="' + tier.cans + '">Submit creation</button>';
  } else {
    detail += " You have " + available + " unused delivered cans; you need " + (tier.cans-available) + " more.";
    action = '<button type="button" class="btn outline" data-start-shop>Shop cans</button><button type="button" class="btn outline" data-eco-dashboard>My rewards</button>';
  }
  if (selectedEcoTier === "free" && !matching) {
    detail += " Add 6 cans to the cart after earning the coupon. First-time buyers also have a separate welcome offer.";
  }
  panel.innerHTML = '<div><span class="eco-status">' + escapeHTML(status) + '</span><h4>' + escapeHTML(tier.title) + '</h4><p>' + escapeHTML(detail) + '</p></div><div class="eco-actions">' + action + '</div>';
}

function selectEcoTier(key) {
  if (!ecoTiers[key]) return;
  selectedEcoTier = key;
  renderTierSelection();
  refreshRecreate();
}

function renderRecreate() {
  renderTierSelection();
  const node = $("eco-account");
  if (!server) {
    node.innerHTML = '<h3>ReCreate & Earn</h3><p>Run the Django server to submit photos, review artwork and redeem rewards.</p>';
    return;
  }
  if (!ecoData) return;
  if (account) {
    node.innerHTML = '<div class="eco-account-head"><div><h3>My ReCreate rewards</h3><p>' + escapeHTML(displayName(account)) + ' · Create, reuse and earn.</p></div><button type="button" class="btn eco-btn" data-eco-submit>New submission</button></div><div class="eco-balance"><div><strong>' + ecoData.purchased + '</strong><span>Delivered cans</span></div><div><strong>' + ecoData.available + '</strong><span>Available to reuse</span></div><div><strong>' + ecoRewards.size + '</strong><span>Active rewards</span></div></div>' + (ecoData.available < 5 ? '<p class="eco-note">At least 5 unused cans from delivered orders are needed. Saved, undelivered orders do not qualify.</p>' : '') + '<div class="eco-submissions">' + (ecoData.submissions.map(renderEcoEntry).join("") || '<p class="eco-note">Your submitted creations and coupons will appear here.</p>') + '</div>';
  } else {
    node.innerHTML = '<div class="eco-account-head"><div><h3>My ReCreate rewards</h3><p>Sign in to view eligible cans, upload a creation and collect rewards.</p></div><button type="button" class="btn eco-btn" data-eco-login>Sign in to ReCreate</button></div>';
  }
  $("eco-gallery").innerHTML = ecoData.gallery.map(s => '<article class="eco-gallery-card"><img src="' + escapeHTML(s.image) + '" alt="' + escapeHTML(s.title) + '" loading="lazy"><div><strong>' + escapeHTML(s.title) + '</strong><p>' + s.cans + ' cans · ' + s.score + '/100</p><span class="eco-status">' + escapeHTML(s.badge) + '</span></div></article>').join("") || '<p>Be the first creator to share your approved upcycled artwork.</p>';
  const board = $("eco-leaderboard");
  board.hidden = !ecoData.leaderboard.length;
  board.innerHTML = '<h3>Creators of the month</h3><ol>' + ecoData.leaderboard.map(s => '<li><strong>' + escapeHTML(s.title) + '</strong> · ' + s.score + '/100 · ' + escapeHTML(s.badge) + '</li>').join("") + '</ol>';
}

async function refreshRecreate() {
  if (!server) { renderRecreate(); return; }
  const ticket = ++ecoRequest;
  try {
    const fresh = await api("recreate");
    if (ticket !== ecoRequest) return;
    ecoData = fresh;
    ecoRewards = new Map(account ? fresh.submissions.filter(s => s.active).map(s => [s.coupon,s]) : []);
    if (coupon.startsWith("ECO-")) renderCart();
    renderRecreate();
  } catch(e) {
    if (ticket === ecoRequest) $("eco-account").textContent = "Could not load ReCreate. Use Refresh gallery to retry.";
  }
}

async function openEco(preferred=5) {
  const required = typeof preferred === "number" ? preferred : 5;
  if (!server) {toast("Start the Django server to use ReCreate."); return;}
  if (!account) {showAccount(); return;}
  await refreshRecreate();
  if (!ecoData || ecoData.available < required) {
    toast("You need at least " + required + " unused delivered cans for this reward.");
    $("eco-account").scrollIntoView({behavior:"smooth"});
    return;
  }
  $("eco-form").reset();
  $("eco-error").textContent = "";
  $("eco-preview").hidden = true;
  $("eco-upload-placeholder").hidden = false;
  if (ecoPreviewUrl) URL.revokeObjectURL(ecoPreviewUrl);
  $("eco-form").elements.cans.max = Math.min(ecoData.available,100);
  $("eco-form").elements.cans.value = required;
  $("eco-eligible").textContent = "You have " + ecoData.available + " eligible cans available to reuse.";
  $("eco-ai-option").hidden = !ecoData.ai_enabled;
  showDialog("eco-dialog");
}

function focusEcoRewards() {
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  refreshRecreate();
  $("eco-account").scrollIntoView({behavior:reduceMotion.matches?"auto":"smooth",block:"start"});
}

$("eco-start").addEventListener("click",openEco);
$("eco-rewards").addEventListener("click",focusEcoRewards);
$("eco-refresh").addEventListener("click",refreshRecreate);
$("welcome-use").addEventListener("click",() => {
  if (!account) {showAccount();return;}
  applyCoupon("WELCOME6");
});
document.addEventListener("click",e => {
  const button = e.target.closest("button");
  if (!button) return;
  if (button.dataset.ecoTier) selectEcoTier(button.dataset.ecoTier);
  if (button.dataset.ecoTierSubmit) openEco(Number(button.dataset.ecoTierSubmit));
  if ("welcomeInfo" in button.dataset) {
    if (!server) {toast("Start the Django server to use the welcome offer.");return;}
    if (!account) {showAccount();return;}
    if (!welcomeEligible()) {toast("This offer is only for first orders. Check your ReCreate rewards instead.");return;}
    if (welcomeReady()) {showDialog("cart-dialog");applyCoupon("WELCOME6");}
    else {$("shop").scrollIntoView({behavior:reduceMotion.matches?"auto":"smooth"});toast("Add any 6 cans to unlock the lowest-priced one free.");}
  }
  if ("ecoDashboard" in button.dataset) focusEcoRewards();
  if ("ecoLogin" in button.dataset) showAccount();
  if ("ecoSubmit" in button.dataset) openEco();
  if (button.dataset.ecoCode) {
    showDialog("cart-dialog");
    $("coupon-input").value = button.dataset.ecoCode;
    applyCoupon(button.dataset.ecoCode);
  }
});
$("eco-file").addEventListener("change", e => {
  if (ecoPreviewUrl) URL.revokeObjectURL(ecoPreviewUrl);
  const photo = e.target.files[0];
  $("eco-preview").hidden = !photo;
  $("eco-upload-placeholder").hidden = !!photo;
  if (photo) {
    ecoPreviewUrl = URL.createObjectURL(photo);
    $("eco-preview").src = ecoPreviewUrl;
  }
});
$("eco-form").addEventListener("submit",async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const button = $("eco-submit");
  const error = $("eco-error");
  error.textContent = "";
  if (form.elements.photo.files[0]?.size > 5*1024*1024) {error.textContent = "Choose a photo under 5 MB.";return;}
  button.disabled = true;
  button.textContent = "Uploading…";
  try {
    const response = await fetch("/api/recreate/submit/",{method:"POST",credentials:"same-origin",headers:{"X-CSRFToken":csrf()},body:new FormData(form)});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Upload failed. Try again.");
    $("eco-dialog").close();
    await refreshRecreate();
    focusEcoRewards();
    toast("Creation submitted! Your review is pending.");
  } catch(err) {error.textContent = err.message;}
  finally {button.disabled = false;button.textContent = "Submit for review";}
});
init();
