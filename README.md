# DayPack Pro — MCA storefront

HTML5, CSS3, vanilla JavaScript, Python / Django and optional MySQL. No React or Node.js is needed.

## Option 1: Instant frontend demo

1. Extract the ZIP to a new folder. Keep your old Day-Pack folder as a backup.
2. Open the **Day-Pack-Pro** folder (not just assets) in VS Code.
3. Right-click index.html → **Open with Live Server**. Alternatively, double-click the HTML file.
4. Shop, filter, search, view product details, add to cart, use a fictional demo mobile and name, verify the displayed OTP, save a delivery address, apply coupons, build a custom pack and simulate checkout.

In this mode no real password is requested. Demo contact details, saved delivery address, cart and order history are saved in browser local storage, not a secure account service. Use fictional data only. No SMS or money is sent.

## Option 2: Full local Django app (Windows)

In VS Code, open Terminal → New Terminal in the Day-Pack-Pro folder. Run:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver
```

Open http://127.0.0.1:8000/ in the browser. Choose mobile OTP for the local demonstration or use username/password registration for a local account. Test the profile, cart, coupons, checkout and My Orders. The demo OTP is displayed on screen; it expires in five minutes, is single-use and is disabled when DEBUG=False. Real phone verification requires an SMS provider.

If the Python launcher is unavailable, replace py with python. Python 3.10 or newer is required.

To view the admin dashboard:

```powershell
.\.venv\Scripts\python.exe manage.py createsuperuser
```

Go to http://127.0.0.1:8000/admin/ and sign in with your superuser account. Django uses built-in hashed passwords, sessions and CSRF protection. Orders are stored in the database and restricted to their own account. The product catalogue is currently maintained in catalog.json and catalog.js, not an editable inventory table.

## Optional MySQL setup

The default SQLite database is intentionally ready for local testing without a database server. MySQL is configured, but requires a running MySQL server and its Python driver.

Create a database and restricted user in your MySQL client using your own password:

```sql
CREATE DATABASE daypack CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'daypack'@'localhost' IDENTIFIED BY 'replace-with-your-own-password';
GRANT ALL PRIVILEGES ON daypack.* TO 'daypack'@'localhost';
```

In the same PowerShell terminal, install the driver and set environment variables:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-mysql.txt
$env:DAYPACK_DB='mysql'
$env:DAYPACK_DB_NAME='daypack'
$env:DAYPACK_DB_USER='daypack'
$env:DAYPACK_DB_PASSWORD='your-actual-mysql-password'
$env:DAYPACK_DB_HOST='localhost'
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver
```

Do not share or commit your actual password. This switches to a new database; existing SQLite account/order data does not automatically transfer.

## New features for the MCA demonstration

- Smart Flavour Finder: select taste, drink collection and maximum per-can price; a rule-based filter recommends affordable matching drinks and explains the match. It does not infer health needs or use AI.
- Build Your Own Pack: choose 4, 6 or 12 cans, mix flavours, set an optional pack budget, monitor the remaining slots and total, then add the entire pack to the cart.
- Coupon engine: DAYPACK10 gives 10% off (rounded down, up to ₹200) with a ₹499 minimum subtotal; MIX50 gives ₹50 off with a ₹799 minimum subtotal. Only one coupon per order. Free demo shipping starts at ₹999 before discounts; otherwise ₹49. Django recalculates prices, discounts and shipping instead of trusting the browser.
- Customer profile: save name, demo phone, street, city, state, PIN and optional landmark; autofill checkout and save an address snapshot with each order.

Viva explanation: DayPack is a personalized beverage e-commerce system. Unlike a basic catalogue-based storefront, it combines taste-and-budget-based recommendations with a configurable multi-flavour pack that updates quantities and pricing in real time, followed by validated checkout.

## Test

```powershell
.\.venv\Scripts\python.exe manage.py test
```

Fourteen automated Django tests cover assets, login/register/logout and CSRF, server-side pricing, invalid quantities, order privacy, delivery, profile persistence, coupon validation, and demo OTP validity and production disablement.

## Important

- Four original sparkling-water can images and the animated hero are preserved from your supplied Figma-based project. Sixteen generated protein-drink packaging concepts follow the silver/white and flavour-colour style of your reference. The new illustrations are not original existing Figma assets, and no original Figma file was modified.
- Original sparkling waters are not proof of protein or fruit juice. New products are illustrations, not verified nutritional formulations. The animated hero uses generated hand-held packaging photography with CSS perspective and pointer parallax, not a rigged 3D model. The original 4 sparkling cans and 16 protein concepts make 20 distinct flavours total. All prices are sample INR figures and the shipping fee/threshold is fictional.
- Paytm/UPI and COD are order payment-method selections only; online payment remains unpaid. A dedicated order-saved receipt shows the reference, amount, payment method, coupon savings, thank-you message, Continue Shopping and View My Orders. No UPI PIN, card, or payment credentials are requested. Real merchant integration, server-side transaction verification, inventory, secure production deployment, and verified product nutrition remain necessary before accepting actual orders.
- For an actual deployment, obtain rights for the artwork and brand and configure TLS, real secrets, secure allowed hosts, production static serving, rate limits and a database backup plan. The built-in development server is for local testing only.
- Each demo order stores its delivery-address snapshot; checking Save address also saves the account profile for future checkout. Use fictional details only. Demo phone sign-in does not establish control of a real phone number; never enable it for real customer data.
- MedlinePlus dietary protein: https://medlineplus.gov/ency/article/002467.htm

Designed for Aman Singh's MCA project.
