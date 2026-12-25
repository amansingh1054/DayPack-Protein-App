# DayPack V4.1 — Selectable ReCreate rewards and welcome offer

Apply this patch to the existing Day-Pack-Pro V4 project (with ReCreate already installed).
Stop the server. Back up your current database and project before applying. Extract the ZIP into the parent "day pack app" folder. If the extracted folder is named Day-Pack-ReCreate-Offers-Update, run this command from the existing Day-Pack-Pro terminal:

    Copy-Item -Path "../Day-Pack-ReCreate-Offers-Update/Day-Pack-Pro/*" -Destination "." -Recurse -Force

The update includes only HTML, CSS, JS, two Python files and this readme. It does not include a database, virtual environment, images or migrations. No new packages or migration are required.

    .\.venv\Scripts\python.exe manage.py runserver

Open http://127.0.0.1:8000/ and refresh with Ctrl+F5.

## Selectable cards
All five reward cards are buttons. On selection the clicked card turns green and shows requirements, earned coupon status, remaining eligible cans and relevant actions. Selecting a card does not grant a coupon. The admin's approved score and can count determine the highest qualifying tier. Earned, unused coupons may be applied from the card directly. Old redeemed coupons remain used. Cards with insufficient credits show how many more unused delivered cans are needed.

## Welcome offer
A separate first-order offer is available for a signed-in customer account with no prior saved orders. Put any six or more cans in the cart. The lowest-priced single can is free. The discount applies automatically unless another coupon is selected. A previous order makes the account ineligible even if the first order did not use the offer. For a college test, create a separate fictional test customer with no orders. Existing users can still earn the Buy 5, Get 1 coupon after an eligible ReCreate submission. No coupon stacking. Shipping is calculated using the pre-discount subtotal, unchanged from the existing store. This is still a local test storefront, with no actual collection or dispatch.

## Checks
28 Django tests passed, including old order flows, ReCreate rewards, first-order eligibility, one-time use, non-stacking, 5-can rejection and cheapest-can calculation. JavaScript syntax and simulated selection/offer logic passed. Live browser testing needs to be done on your laptop.
