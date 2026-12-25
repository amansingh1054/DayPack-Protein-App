# DayPack ReCreate & Earn — V4 update

This is an incremental update for Day-Pack-Pro V3. It keeps the existing storefront, 20-product catalog, hero animations, account, cart, coupons, order receipts, database and administrator account. Do not replace or delete your existing db.sqlite3 or .venv. The patch does not include either.

## Install on Windows

1. Stop the Django server with Ctrl+C in the existing VS Code terminal.
2. Make a copy of the entire existing Day-Pack-Pro folder, or at minimum back up db.sqlite3 to a separate location.
3. Extract Day-Pack-ReCreate-Update.zip. Copy the contents of its Day-Pack-Pro folder into your existing Day-Pack-Pro folder. Merge directories and replace the included files when prompted. Do not delete any other files.
4. Open the existing Day-Pack-Pro folder in VS Code. Run these commands one by one:

    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv\Scripts\python.exe manage.py migrate
    .\.venv\Scripts\python.exe manage.py runserver

5. Open http://127.0.0.1:8000/ and use Ctrl+F5 to refresh. The navigation will include ReCreate & Earn.

## College demonstration

1. Log in to a test customer account, add at least 5 cans, and place a fictional Cash on Delivery order.
2. Open http://127.0.0.1:8000/admin/ in a separate private browser window or browser profile; log in with the existing admin account.
3. Under Store > Orders, tick the test order, choose "Mark selected orders as delivered (only after delivery)" and click Go. In a real store, perform this action only after confirmed delivery. This project does not actually dispatch orders or collect payments.
4. Return to the customer account, select ReCreate & Earn, and click Submit your creation. Upload your own artwork photo, enter the number of used cans and confirm originality. Gallery sharing is optional.
5. In admin, open Store > Recreate submissions. Click the submission, inspect the picture, and enter Creativity (0–40), Reuse (0–30), Design (0–20), Usefulness (0–10) and feedback. Save. Return to the list, tick the submission and choose "Approve reviewed creations and issue eligible rewards". Click Go. No reward is granted merely by uploading.
6. Back on the customer page, click Refresh gallery or My rewards. After approval, the eligible coupon is displayed. Add the qualifying cans to the cart, use the coupon and place an order. The receipt reflects the server-calculated discount. The coupon is then marked used.

## Reward rules

| Cans | Score | Reward | Cap |
| --- | --- | --- | --- |
| 5+ | 60+ | Buy 5 get 1 free, lowest-priced can in a cart of at least 6 | One can |
| 10+ | 70+ | 20% | ₹150 |
| 10+ | 85+ | 25% | ₹200 |
| 15+ | 85+ | 30% | ₹250 |
| 20+ | 90+ | 50% | ₹350 |

The highest qualifying tier wins; approved scores under 60 earn no coupon. Percentage rewards require ₹499 minimum cart subtotal. Shipping follows the existing rules. All rewards are account-specific, one-use, non-stackable, valid for 30 days, and verified again at checkout. Rejected submissions release reserved cans. Eligibility uses delivered order quantities; saved orders do not qualify. Identical decoded images are blocked across accounts; modified or reused photos may still require manual moderation. AI cannot prove originality, hidden can count or the actual reuse of an individual purchased can.

## Optional image AI review

The default workflow is manual and does not require any API service. The included optional OpenAI Responses API integration is designed for advisory image scores only. To enable it, obtain your own OpenAI API key with billing and select an available vision-capable model. API usage may incur charges and is separate from the website's test checkout. Keep the key in a server-side environment variable, never in JavaScript, Git, or screenshots. In the same PowerShell terminal before starting the server:

    $env:OPENAI_API_KEY = "<your own API key>"
    $env:DAYPACK_VISION_MODEL = "<your available vision-capable model>"
    .\.venv\Scripts\python.exe manage.py runserver

New submissions can explicitly consent to AI image review when both settings are configured. In admin, select a pending submission with consent and choose "Request advisory AI scores (customer consent required)". Inspect the evidence and edit the provisional score/feedback before approval. AI failure leaves the entry pending for manual review. Existing submissions without consent must use manual review. For model availability and setup see https://developers.openai.com/api/docs/guides/images-vision and https://developers.openai.com/api/docs/quickstart .

Only JPEG/PNG/WebP images up to 5 MB are accepted. Photos are resized and normalized to JPEG, removing metadata, then stored within the database. Private photo access is limited to the owner and authorized admins, except for customer-opted-in approved gallery photos. Avoid faces, personal documents or addresses in photos. Gallery titles, scores and craft photos are visible to other visitors only after approval with consent. No automated originality verification, real SMS, shipment or payment integration is provided. Production launch would require further security, retention, moderation and operational work.

## Verification

Run the tests in the existing folder:

    .\.venv\Scripts\python.exe manage.py test store

These tests use an isolated test database, not your existing customer records. Image AI tests mock the provider response; a real API call needs valid credentials and was not performed.
