# ApnaKart – Hyperlocal Multi-Vendor Grocery Marketplace

A beginner-friendly web MVP built with React + Vite, Node.js + Express, MongoDB, JWT authentication and local product-image uploads.

> **Phones and laptops?** The site installs as an app on Android, iPhone and Windows: see [APPS.md](APPS.md).
>
> **Deploying?** See [DEPLOY.md](DEPLOY.md): Docker, Render or plain Node, with HTTPS notes (needed for live location).

## Included modules
- Customer, Vendor, Delivery Partner and Admin roles
- Account creation and login
- Role-based API protection
- Vendor approval workflow (admin approval required)
- Product listing and vendor product creation
- Product image upload
- Order placement with **Cash on Delivery (COD) only** — no online payment gateway
- **Multi-language UI: English, मराठी (Marathi), हिन्दी (Hindi)** with a language switcher in the header (choice is remembered)
- Admin overview and vendor approval
- Separate role-aware dashboard views

## Customer features
- **Search & filters:** text search, category, min/max price, in-stock only and sorting (server-side, `GET /api/products?q=&category=&minPrice=&maxPrice=&inStock=1&sort=`).
- **Cart:** add from any product card with a quantity selector; the cart is saved per user in the browser, merges duplicates and is capped at the available stock. One checkout can span several shops.
- **Wishlist:** heart icon on products; stored on the server (`/api/wishlist`).
- **Delivery estimate:** 45 min for one shop, +15 min per extra shop. Shops deliver 08:00–21:00 IST; orders outside those hours are scheduled after opening (see `backend/src/utils/delivery.js`). Shown on product cards, in the cart and on each active order.
- **Reorder:** one click on a past order puts its still-available items into the cart at current prices.

## Vendor features
- **Product management:** list, edit (details, price, image), show/hide, delete (soft-delete) and quick stock updates; low-stock and out-of-stock badges.
- **Availability requests:** new orders reserve stock and wait for the shop to answer. *Items available* moves the order to Accepted once every shop has confirmed; *Not available* returns the reserved stock, removes those items from the total and cancels the order if nothing is left. After confirming, the vendor can mark the order Packed. Vendors only see their own items.

## Product list & categories
- **Admin:** the *All products* panel on the admin dashboard lists every product from every shop (including hidden ones) with the vendor's store name; filter by search, category or shop. API: `GET /api/products/catalog`.
- **Vendor:** the *Marketplace* tab shows other shops' visible products with their store names (your own products stay under *My products*).
- **Vendor categories:** the *My categories* tab lets a vendor add their own categories (max 40 characters, no duplicates of built-in ones). They appear in that vendor's product form, and in the customer category filter once a product uses them. A category can only be deleted while none of your products use it. API: `/api/categories`.

## Admin panel
The admin dashboard has tabs: **Overview** (user/vendor/product/order counts, cash collected, orders by status, pending approvals), **Vendors** (shop, contact, approval, product count; approve/revoke), **Users** (all accounts, filter by role, search), **Products** (all shops incl. hidden), **Categories** (vendor-created categories with owner shop and image) and **Orders**.

## Category approval (vendor categories -> built-in list)
- A vendor suggests a category in *My categories*. It starts as **Awaiting approval** and cannot be used on products yet.
- **Admin -> Categories** lists every suggestion (pending first, with filters and a badge on the tab). **Approve** makes it a marketplace category: it appears in the customer category tabs / tiles and in the category list of *every* vendor, just like the built-in ones. **Reject** (with an optional reason shown to the vendor) keeps it hidden. An approved category that no product uses can be removed.
- Bulk upload with "create new categories" submits the new categories for approval; those products are imported **hidden** and switch on automatically when the category is approved.
- Categories created before this feature have no status and are treated as approved, so nothing existing changes. API: `PATCH /api/admin/categories/:id/review` (`decision`, `note`), `DELETE /api/admin/categories/:id`, `GET /api/categories`, `GET /api/categories/mine`.

## Offers, sale prices and coupons
- **Old price (MRP):** vendors can add an optional *Old price* to a product (also an optional `mrp` / `old price` column in bulk upload). When it is higher than the selling price, customers see it crossed out next to the price, with a "% OFF" badge; the cart shows it too. The filter panel has an "On offer only" switch (`GET /api/products?onSale=1`). Orders are always charged the selling price.
- **Coupons:** admin (**Admin -> Coupons**) and vendors (**Coupons** tab) create discount codes: percent or flat amount, optional max discount, minimum order, start/expiry date, total uses and uses per customer. In both screens the *create a coupon* form sits directly under the filters. An admin coupon discounts the whole cart; a vendor coupon only discounts that vendor's items.
- **Customers** see live coupons in an *Offers for you* strip under the shop filters (tap to copy) and apply a code in the cart. The server re-checks the code against real prices; the discount is stored on the order (`subtotal`, `discount`, `coupon`, `total`) and the cash to collect is the discounted total.
- If a shop marks items unavailable, the discount is recalculated for the remaining items. Cancelling an order gives the coupon use back.
- A vendor's own coupon is deducted from that vendor's order total; an admin coupon is platform-funded, so vendors still see the full item value. The vendor dashboard sales charts show item value before coupons.
- API: `GET /api/coupons/available` (public), `POST /api/coupons/validate` (customer), `GET/POST/PATCH/DELETE /api/coupons` (admin, vendor).

## Delivery partner verification (documents + Admin approval)

**A delivery partner cannot take, accept, decline or start any delivery until Admin has approved all of their documents.** The server enforces this (a hand-made API call is refused too), and the app shows it clearly.

**Partner side** (*Delivery tasks -> Documents*)
- A new partner lands on the dashboard with a status banner and the **Documents** tab open. Order buttons are locked (greyed out) and the *Open orders* list is hidden, so unverified partners never see customer addresses.
- Four mandatory documents: **ID proof** (Aadhaar / PAN / Voter ID), **Driving licence** (with expiry date), **Vehicle registration (RC)** and a **Selfie**. Plus the vehicle type and number. JPG, PNG, WEBP or PDF, max 5 MB (the selfie must be a photo).
- Each document shows its state: *Not uploaded / Under review / Approved / Needs attention (with Admin's note) / Expired*, and a progress bar ("2 of 4 documents approved").
- A rejected or pending document can be uploaded again. An **approved** document is locked, so it cannot be swapped without a new review.
- An expired licence automatically blocks the partner again until a new one is approved.

**Admin side** (*Admin -> Delivery partners*)
- List with filters (*Needs review / Action needed / Verified / On hold / All*), search by name, email, phone or vehicle number, and a badge on the tab for partners waiting for review.
- *Review documents* opens the partner's files (images and PDFs) and lets Admin **Approve** or **Send back** each one (a note is required when sending back; the partner sees it and gets a notification). When the last document is approved the partner is verified automatically and notified.
- *Put on hold* / *Re-activate* suspends or restores a partner. Putting a partner on hold (or sending back / replacing a document) returns their deliveries that have not started to the open pool. A parcel already out with the customer can still be completed.
- Admin can only **assign** orders to verified partners. The old *Approve* button for delivery partners (Users tab, Overview) now opens the document review; the API refuses to approve a partner whose documents are not all approved.

**Privacy.** Documents are stored in `backend/uploads/private/`, which is **not** served publicly. Files are only returned by logged-in routes to the partner who owns them or to an admin, with `no-store` caching. The real file type is checked from the file's first bytes (not the name), and files get random names.

**Existing delivery partners** created before this update have no documents, so they are treated as *not verified* until they upload them and Admin approves. Deliveries they had already started can still be finished.

API: `GET /api/partner/me`, `PUT /api/partner/vehicle`, `POST /api/partner/documents/:kind` (multipart `file`, `expiresOn` for the licence), `GET /api/partner/documents/:kind/file`; admin: `GET /api/admin/partners`, `GET /api/admin/partners/:id`, `PATCH /api/admin/partners/:id/documents/:kind` (`decision`, `note`), `GET /api/admin/partners/:id/documents/:kind/file`. The rules live in `backend/src/utils/partnerDocs.js` (change `DOC_TYPES` to add or drop a required document); check them with `npm run test:partner` in `backend`.

### Delivery partner earnings & payment history

- **Partner -> Earnings tab:** today, this week (Monday start), this month, and the **balance still to be paid to the partner**; a 7-day bar chart; *Completed deliveries* (each with the amount earned) and *Payment history* (every payment Admin has made, with method and reference). Days are counted in Indian time (IST).
- **Pay rule** (Admin -> Delivery partners -> *Partner pay per delivery*): a partner earns a **base amount plus a share of the delivery fee the customer paid** (defaults: Rs 25 + 50%). The pay is stored on the order when it is delivered, so changing the rule never changes past deliveries. Delivered orders from before this update are worked out from the current rule.
- **Payments** (Admin -> Delivery partners -> *Review documents* -> Earnings): Admin sees the same summary, records a payment (amount, UPI / bank / cash, reference, note) and the partner is notified. A payment can never be more than the partner is owed. Payments are never edited or deleted, so the history is a reliable record.
- API: `GET /api/partner/earnings`; admin: `GET/PUT /api/admin/settings/partner-pay`, `GET /api/admin/partners/:id/earnings`, `POST /api/admin/partners/:id/payouts`. Check the rules with `npm run test:earnings` in `backend`.

### Delivery management (requests, accept / reject, pickup, completion)

Partner dashboard -> **New requests** and **My deliveries** tabs (a partner must be verified first).

1. **New delivery requests.** When a shop marks an order *Packed* and nobody is assigned, every verified, active partner gets an in-app notification. The **New requests** tab lists Admin offers first, then the open pool, with a counter on the tab and on the dashboard.
2. **Accept / reject.** *Accept* (offer) or *Take this order* (pool) makes the partner the order's owner. *Reject* asks for a reason (too far / busy / vehicle problem / other). A rejected Admin offer returns to the pool and is announced to the other partners; a rejected pool order is hidden for that partner only. Admin is notified and sees *Rejected by ...* on the order.
3. **Pickup confirmation.** The partner taps *I'm at the shop: send OTP*, reads the code to the shop and the shop confirms it (see *Pickup OTP: partner <-> shop handover* below). This stores `pickedUpAt`, adds a timeline step, starts the delivery and sends the customer their OTP.
4. **Delivery completion.** The partner enters the customer's 6-digit OTP and, for cash orders, ticks that the cash was collected. The server refuses completion without the OTP or the cash confirmation. It then stores `deliveredAt` / `cashCollected`, marks the order paid and fixes the partner's pay.

API: `POST /api/orders/:id/claim | accept | decline` (`reason`) `| pickup`; `PATCH /api/orders/:id/status` with `status: "delivered"`, `otp`, `cashCollected: true`. New order fields: `declines[]`, `pickedUpAt`, `cashCollected`. Strings are in `frontend/src/i18n.dm.js` (English, Marathi, Hindi).

### Live location tracking

- **Share live location (partner).** While a partner has an accepted order that is *Packed* or *Out for delivery*, the dashboard shows a **Live location** bar with an on/off switch. The browser's GPS is read continuously and sent to the server every 8 seconds. It needs HTTPS (or localhost), the browser's location permission and the page kept open. Sharing stops automatically when the order is delivered, cancelled or handed back.
- **Customer delivery address.** The typed/saved address stays the source of truth. Customers can also tap **Use my current location** (checkout and *Profile -> Saved addresses*) to store an exact pin; it is saved with the address and copied onto each order as `dropLocation`. The pin is optional.
- **Google Maps navigation.** The partner gets **Navigate to customer** (exact pin when there is one, otherwise the address text) and, before pickup, **Navigate to shop** for every shop (from the shop's address). Customers and Admin get **Open in Google Maps** on the partner's last position. These are plain `google.com/maps` links, so no API key or billing is needed.
- **Distance and estimated arrival.** For an order out for delivery with both positions known, the customer card shows *Arriving in about N min (around hh:mm)* and *N km away*, plus an OpenStreetMap view of the partner. The partner sees the same distance and time. Distance is straight-line x 1.3 (road factor) and time assumes 20 km/h plus 2 min handover (`backend/src/utils/geo.js`); it is an estimate, not turn-by-turn routing. Without a pin there is no distance, and the slot ETA is shown as before.
- **Privacy.** The partner's position is visible to the customer only while the parcel is out for delivery, and a position older than 2 minutes is shown as *Last seen* rather than *Live*. Shops never receive any location. The raw position is cleared when the delivery ends.
- API: `POST /api/orders/:id/location` (`lat`, `lng`, `accuracy`; assigned partner), `GET /api/orders/:id/tracking` (customer, partner, admin); addresses accept `lat`/`lng`; orders place with `lat`/`lng` for a typed address. Orders carry `tracking` for customer, partner and admin. Check the maths with `npm run test:tracking` in `backend`.

### Availability management (delivery partners)

- **Go online / offline.** A switch at the top of the partner dashboard. Only verified partners can go online. Going offline clears any break.
- **Working hours.** Optional: pick start and end time (Indian time) and the working days. A shift that ends after midnight (22:00-02:00) counts for the day it started. With hours switched off the partner is available whenever they are online.
- **Break mode.** 15 / 30 / 60 / 120 minutes. The break ends by itself (or with *End break*); no new requests arrive meanwhile.
- **Availability status.** One status drives everything: *Available*, *On break*, *Outside working hours*, *Offline* or *Not verified*. It is shown to the partner (with a plain explanation) and to Admin (on *Delivery partners* and in the assign list).
- **What it controls.** Only *Available* partners get *New delivery request* notifications, see the open pool, can take or accept an order, and can be assigned by Admin (unavailable partners are greyed out in the assign list and the API refuses). Offers a partner has not accepted go back to the open pool when they go offline or start a break. **Deliveries already accepted always continue**, whatever the status.
- **Existing partners start offline** after this update and must press *Go online* once.
- API: `GET/PUT /api/partner/availability` (`online`, `hours: {enabled, start, end, days}`), `POST/DELETE /api/partner/break` (`minutes`); admin lists include `availability`. Rules live in `backend/src/utils/availability.js`; check them with `npm run test:availability` in `backend`.

### OTP delivery verification, confirmation and history

- **Customer delivery OTP.** Every order gets a 6-digit OTP, shown to the customer on the order (only while it is active) and sent when the delivery starts. **Send the OTP again** re-sends it by app notification (and SMS / email when enabled), at most once a minute and 5 times per order.
- **Verify OTP before completion.** After pickup the partner enters the code and presses **Verify OTP** (`POST /api/orders/:id/verify-otp`). A wrong code shows how many attempts are left; after 5 wrong tries the order is locked. Only after a successful verification can the partner tick the cash hand-over and press **Complete delivery**; the server refuses completion without a verified OTP (sending `otp` with the final request still works as before). Admin can **Reset OTP** on a locked order (`POST /api/orders/:id/reset-otp`): a new code is created, attempts are cleared and the customer is sent the new code.
- **Delivery confirmation.** When the order is closed, the customer, partner and Admin see a *Delivery confirmed* card: time, partner, *Customer OTP verified*, cash collected and, if the customer pinned their location, how far from that pin the partner was at hand-over (`deliveredLocation`, kept when live tracking stops).
- **Delivery history.** Partner dashboard -> **History**; Admin -> **Delivery history** (all partners or one). Filters: today / 7 days / 30 days / all, plus search by order number, address or customer. Each delivery shows date and time, trip minutes, address, amount, cash collected, OTP proof and (for the partner) what they earned; the top shows the number of deliveries, cash collected and earnings. API: `GET /api/orders/deliveries/history?range=today|7d|30d|all&partner=&q=`.
- New order fields: `otpVerifiedAt`, `otpSentAt`, `otpResends`, `deliveredLocation`. Older delivered orders have no OTP record and show *OTP not recorded*.

### Reward points (loyalty)

- Customers earn points on every **delivered** order and spend them at checkout. Points stack with coupons: the coupon is applied first, then points pay for part of what is left.
- **Rules** (Admin -> *Reward points*): points earned per Rs 100 paid (default 2), value of one point (default Rs 1), and the most of an order points may pay for (default 50%). Admin can switch the whole feature off. Points are earned on the item value actually paid (after coupon and points, excluding delivery fee).
- **At checkout** the cart shows the balance and a *Use N points* tick box. The server re-checks the balance and limits against real prices and takes the points atomically, so the same points cannot be spent twice.
- **Orders** store `pointsUsed`, `pointsDiscount`, `pointsEarned` and the rates in force at order time. `total = subtotal - coupon - points + delivery fee`; the cash to collect is that total.
- **Cancelled** orders give spent points back (once). If a shop marks items unavailable, points that no longer fit the smaller order are returned and the totals are recalculated. An **approved refund** takes back the points that order earned (never below zero).
- Points are platform-funded like an admin coupon: vendors always see the full item value and never see points fields.
- Customers see their balance and history under *My orders*, and get an in-app notification when points are earned or returned.
- API: `GET /api/loyalty` (customer: balance, rules, history), `GET/PUT /api/admin/settings/loyalty` (admin), `redeemPoints` on `POST /api/orders`. Check the rules with `npm run test:loyalty` in `backend`.

### Fixes in this version

- Admin can no longer jump an order straight to *delivered* (skipping the OTP and cash hand-over): status moves one step at a time, or to cancelled. The admin dropdown only offers the allowed steps.
- Admin accepting an order marks its still-pending items as available.
- Phone numbers are validated at registration, the same as in the profile.
- Removed an unused delivery-estimate request that ran on every tab change, and unused imports/variables.

## Returns (customer return with reason + photos, partner pickup, handover to the shop)
A customer can return delivered items within 7 days (`RETURN_WINDOW_DAYS` in `backend/src/utils/returns.js`).
1. **Customer** - Orders > "Return items": choose the items and quantities, a reason and 1-4 photos of the item. One return is created per shop.
2. **Shop or Admin** - Returns: either one can approve or reject (the first decision counts; the other is told). The photos are shown, and a reason is required to reject. Approving creates a 4-digit **pickup code** that only the customer sees, and tells the delivery partners.
3. **Delivery partner** - Returns: takes the pickup, goes to the customer, **checks the item** and takes photos, and enters the customer's pickup code to collect it. If the item is not as described the partner reports the problem with photos instead (nothing is taken; Admin and the shop are told).
4. **Handover** - the partner takes it to the shop and uploads a **handover photo** as proof. The shop then confirms it received the item (OK, or a problem with a note) and can add the items back to stock.
5. **Admin** - Returns: sees everything, settles a failed pickup (send another partner, or reject), and records the refund once the shop has the item back.

All photos are private files (`backend/uploads/private`), only handed out through `/api/returns/:id/photo/...` to the people involved. API: `/api/returns` (eligibility, create, mine, decision, claim, pickup, handover, receive, refund, resolve, cancel, new-code). Check the rules with `npm run test:returns` in `backend`.

## Order notifications
- **In-app bell** (header): every user gets order updates there, with an unread count; it refreshes every 30 seconds and when the tab regains focus. Users can turn email and SMS/WhatsApp on or off in the bell panel, and can allow browser alerts (shown while the app is open in a tab).
- **Who is told what:** customer - placed, confirmed, packed, partner assigned, out for delivery (with the delivery OTP), delivered, cancelled, refund decision; vendors - new order, cancelled by customer/admin, new review; delivery partners - new delivery offered.
- **Email + SMS/WhatsApp** go out for the important events (new order, confirmed, out for delivery, delivered, cancelled, delivery offer, refund). Messages are sent in the language the user picked in the app (English / Marathi / Hindi).
- **Setup:** email uses the existing `SMTP_*` settings. SMS/WhatsApp uses Twilio: set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_WHATSAPP_FROM` and/or `TWILIO_SMS_FROM` in `backend/.env` (WhatsApp is tried first, SMS is the fallback). With nothing set, messages are printed in the server console, so you can test everything locally. For WhatsApp in production, Twilio/Meta require approved message templates for business-initiated messages.
- A failing or slow provider never blocks an order: notifications are sent in the background. API: `GET /api/notifications`, `POST /api/notifications/read`, `PATCH /api/notifications/prefs`.

## Live order tracking
- Each customer order has a **Track order** timeline (Placed -> Confirmed -> Packed -> Out for delivery -> Delivered, or Cancelled) with the time of every step. Open orders update on their own every 20 seconds while the Orders tab is open, and instantly when a notification arrives.
- Once a delivery partner has accepted the order, the customer sees the partner's name, phone number and a **Call** button. The phone number is shared only while that partner is on the job (packed / out for delivery), never to vendors, and disappears after delivery. Older orders without history show the dates they do have.

## Multiple order assignment (several orders to one delivery partner)
- Admin -> Orders shows **Assign orders together**: waiting orders (confirmed or packed, no partner yet) are grouped automatically. Pick an available partner and assign the whole group in one step. The partner gets one notification and one card with **Accept all / Reject all** (single orders can still be accepted or rejected one by one).
- Two orders are *compatible* when their drop pins are within **Max distance between drops** (straight line) and their delivery slots overlap or are within **Max gap between slots**. A partner never holds more than **Max open orders per partner**. Set all three in Admin -> Delivery (1 = batching off). Orders without a map pin or slot are not grouped automatically.
- The server re-checks the rules (including the orders the partner already carries) and assigns all-or-nothing. If it refuses, Admin sees why and can choose **Assign anyway**.
- API: `GET /api/orders/batches/suggestions`, `POST /api/orders/assign-batch {partnerId, orderIds, force?}`, `POST /api/orders/batch/:batchId/accept|decline`. Orders in a batch share `batchId`; an order that is rejected, cancelled or re-assigned leaves its batch.
- Rules live in `backend/src/utils/batching.js`; check them with `npm run test:batching`.

## Route optimization (best order for several deliveries)
- A delivery partner with 2 or more open deliveries sees **Suggested route** at the top of *My deliveries*: the order in which to visit the shops (pickups) and customers (drops), with an arrival time for each stop, the km between stops and a warning when a drop may miss its delivery slot. **Open full route in Maps** sends the whole route to Google Maps.
- Rules: every shop of an order is visited before that order's drop; the plan minimises driving time and treats a late drop as much worse than a longer drive. Up to 12 stops are solved exactly, more are planned greedily. The plan starts from the partner's last shared position (kept fresh by live location sharing), otherwise from the first stop. It also shows how many km it saves compared with doing the orders one by one.
- Needs map pins: drops use the customer's pin; shops can now pin their location (Vendor -> Shop profile -> *Shop location on the map*, optional). Stops without a pin are listed separately, to be done by address.
- Only packed or out-for-delivery orders are planned; orders still being packed are mentioned but left out. Distances are estimates (straight line scaled for roads, city speed), as in live tracking.
- API: `GET /api/orders/route` (delivery partner). Rules live in `backend/src/utils/routing.js`; check them with `npm run test:routing`.

## Order preparation timer (shop side)
- On each confirmed order a shop moves its part through **Accepted -> Preparing -> Packed -> Ready for pickup**. Starting to prepare asks how many minutes are needed (the shop's usual time, set in Shop profile, is suggested); a live countdown then shows time left, and turns red when the shop is over the promised time. Steps cannot be skipped, except with *Skip the timer, mark ready*.
- Preparation starts once every shop has confirmed availability (the order is then "accepted"). In an order with several shops each shop has its own steps; the order becomes **packed** (ready for the delivery partner) only when every shop is ready. Admin moving an order to packed marks all shops ready.
- Customers, Admin and the delivery partner see how far the order is ("Being prepared - ready by 6:40 pm", "2 of 3 shops ready", a note when it runs late). The customer is told when preparing starts; the partner is told when the order is ready for pickup.
- Vendor -> Orders shows the last 30 days: average preparation time, share of orders ready within the promised time, and average wait before starting. Orders where the timer was skipped are not counted.
- API: `POST /api/orders/:id/prep {stage, minutes?}` or `{skip:true}`, `GET /api/orders/prep-stats`. Rules live in `backend/src/utils/prep.js`; check them with `npm run test:prep`.

## Reviews and ratings
- After an order is **delivered**, the customer can **Rate order**: one rating (1-5 stars + optional comment) for each shop and each product in it. Only delivered items can be rated, once per product/shop (it can be edited later).
- Average ratings show on product cards and shop cards (`4.3 (12)`); tapping a rating opens the reviews with a star breakdown. The vendor gets a notification for each new review.
- API: `GET /api/reviews/product/:id`, `GET /api/reviews/shop/:id` (public), `GET /api/reviews/mine`, `POST /api/reviews`, `DELETE /api/reviews/:id`.

## Buy again and repeat order
- The shop home shows a **Buy again** shelf (most-ordered first, current price and stock, out-of-stock items left out) with a **Repeat last order** button that fills the cart with your latest order. Every order in *My orders* also has a **Reorder** button. API: `GET /api/orders/buy-again`.

## Category images
When a vendor adds a category they can upload an optional image (JPG/PNG/WEBP, max 5 MB), and later change or remove it from *My categories*. The image is used on the category tile in the customer shop (falls back to a product photo, then an emoji). API: `POST /api/categories` (multipart `name`, `image`), `PATCH /api/categories/:id` (multipart `image` or `removeImage=true`).

## Customer shop layout
The customer Shop tab uses a quick-commerce layout: category tabs, a banner, a "Shop by Category" tile grid, horizontal product shelves per category, ADD buttons that turn into quantity steppers, and a floating cart bar. Category tiles show a product photo from that category when available.

## Requirements
- Node.js 18 or newer (check with `node -v`)
- MongoDB Community Server running locally, **or** a free MongoDB Atlas cluster
- npm (comes with Node.js)

## Quick start (about 5 minutes)

### 1. Backend
```bash
cd backend
cp .env.example .env          # Windows Command Prompt: copy .env.example .env
npm install
```
Open `backend/.env` and set:
- `MONGO_URI` - leave as is for local MongoDB (`mongodb://127.0.0.1:27017/ghardukan`) or paste your Atlas connection string
- `JWT_SECRET` - any long random text (the server refuses to start without it)

Start it:
```bash
npm run dev
```
You should see `ApnaKart API running on http://localhost:5000`. Check http://localhost:5000/api/health in a browser: it should say `"status":"ok"`.

### 2. Create the first admin
In the same `backend` folder (MongoDB must be running):
```bash
npm run create-admin -- you@example.com "Your Name" "choose-a-password"
```
This creates the admin account (or promotes that email if it is already registered). Admins cannot be created from the public sign-up form on purpose.

### 3. Frontend
Open a **second** terminal:
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 and log in with the admin account.

### 4. Try the full flow
1. Register a **Vendor** and a **Delivery Partner** (new accounts), then log in as admin and approve both under *Overview -> Pending approvals*.
2. As the vendor: add products (or use *Bulk upload*).
3. Register a **Customer**, add products to the cart and place a Cash-on-Delivery order.
4. Vendor confirms availability and packs; the delivery partner takes the order, starts delivery and enters the customer's 6-digit OTP.

### Troubleshooting
- **"Network Error" / "Cannot reach the server"** - the browser cannot reach the backend. Open http://localhost:5000/api/health: it must show `"status":"ok"` and `"database":"connected"`. If the page does not open, start the backend (`npm run dev` in `backend`). If it says `"database":"not connected"`, start MongoDB (or fix `MONGO_URI`); the backend keeps retrying every 5 seconds.
- **"Invalid email or password"** - log in with the exact email and password you used in `npm run create-admin`.
- **`MongoDB connection failed`** - MongoDB is not running or `MONGO_URI` is wrong. Start the MongoDB service (or check your Atlas IP allow-list and password).
- **`Missing MONGO_URI and JWT_SECRET`** - you have not created `backend/.env` yet (step 1).
- **Pages load but nothing saves / network errors** - the backend is not running on port 5000. If you changed the port, set `VITE_API_URL` in `frontend/.env` (copy `frontend/.env.example`).
- **Images do not show** - uploaded images are saved in `backend/uploads/`; keep the backend running and `VITE_API_URL` pointing to it.
- **No password-reset email** - without `SMTP_*` settings the reset link is printed in the backend terminal.

> Prefer MongoDB Compass? You can still set a user's `role` to `admin` and `isApproved` to `true` by hand instead of running the script.

## Account roles
- Customer: self-registers and can browse/order.
- Vendor: self-registers, but must be approved by Admin before listing products.
- Delivery Partner: self-registers, but must be approved by Admin.
- Admin: created only by an existing administrator / database owner.

## Product images
Vendor dashboard includes an image file field. Images are uploaded to `backend/uploads/` and served from `/uploads/...`.
For production, replace local uploads with Cloudinary, S3 or another persistent object-storage service.

## Important production work before public launch
This is an MVP starter, not a production-certified commerce platform. Before launch add:
- OTP/email verification, password reset, rate limiting and audit logs
- Vendor payout / COD cash-reconciliation process for delivery partners
- GST/TCS accounting and seller invoices
- FSSAI and seller-document verification workflows
- Delivery assignment, live tracking and proof of delivery
- Refunds, cancellations, dispute handling and customer support
- Privacy policy, terms, grievance officer and security review
- Cloud image storage, backups, monitoring and HTTPS

## Payment: Cash on Delivery only
- Every order is created with `paymentMethod: "COD"` and `paymentStatus: "pending"`. The API rejects any other method.
- When the delivery partner (or admin) marks an order **Delivered**, the payment is marked **paid** (cash collected).
- Cancelling an order restores product stock; placing an order reduces it.
- No Razorpay or other gateway is used, and no card data is handled.

## Languages
Translations live in `frontend/src/i18n.js` (English, Marathi, Hindi). To add a string, add the key to all three language blocks and use `t("key")` in the UI. Server error messages are translated on the client.

---

## New in this version

### Delivery assignment, accept flow and delivery OTP
- **Open pool:** once a shop packs an order, every approved delivery partner sees it under *Open orders* and can **Take this order** (first partner wins; the claim is atomic).
- **Admin assignment:** in *Admin → Orders*, pick a delivery partner from the dropdown on a confirmed/packed order. The partner sees it as "Assigned to you" and can **Accept** or **Decline** (decline sends it back to the pool). Choosing the empty option clears the assignment.
- **Partner flow:** accept → wait for packing → **Start delivery** → enter the customer's OTP → **Complete delivery** (cash is marked collected).
- **Delivery OTP:** a 6-digit code is created with every order. Only the customer sees it (in *My orders*, while the order is active). The partner must type it to mark the order delivered. After 5 wrong tries the order locks for the partner; an admin can still close it from the status dropdown.

### Cancel and refund requests
- Customers can **cancel an order until it is packed** (statuses *placed* and *accepted*), with an optional reason. Stock is returned. Because payment is Cash on Delivery nothing has been charged, so no refund is needed.
- For **delivered, paid orders** customers can **Request refund** (within 7 days, reason required). Admins approve or reject with a note in *Admin → Orders*. Money is returned outside the app (COD), so approval records the decision.
- When a vendor marks items unavailable they are asked for a **reason**, which the customer and admin can see. If every item is rejected the order is cancelled with that reason.

### Password reset and profile
- *Forgot password?* on the login card emails a reset link (valid 30 minutes, single use). Configure `SMTP_*` and `MAIL_FROM` in `backend/.env`. **With no SMTP configured, the link is printed in the backend console**, which is handy for local testing.
- The **Profile** button in the header lets every user edit name and phone (vendors also shop name; vendors/partners their address) and change their password.

### Saved addresses
- Customers manage several addresses (Home, Work, Other, or a custom label) under **Profile**, with a default.
- At checkout they pick a saved address or type a new one (with an option to save it).

### Setup notes
- Run `npm install` in `backend/` again: a new dependency, `nodemailer`, was added.
- New API routes: `POST /auth/forgot-password`, `POST /auth/reset-password`, `PATCH /auth/profile`, `POST /auth/change-password`, `POST|PUT|DELETE /auth/addresses`, `PATCH /auth/addresses/:id/default`, `PATCH /orders/:id/cancel`, `POST /orders/:id/refund-request`, `PATCH /orders/:id/refund`, `PATCH /orders/:id/assign`, `POST /orders/:id/claim|accept|decline`, `GET /admin/delivery-partners`.
- Existing orders created before this update have no OTP, so partners cannot complete them; an admin can mark those delivered from the status dropdown.

---

## Vendor tools (v9)

### Dashboard (Vendor → Dashboard, the first tab)
- **Today:** orders received, sales, orders delivered, orders waiting for your confirmation, orders to pack and orders out for delivery (the last three link to the Orders tab). "Today" uses India time (IST).
- **Last 7 days** sales chart, plus 7-day and 30-day sales and order totals. Sales count your own items in orders that are not cancelled, and skip items you marked unavailable.
- **Top 5 products** by units sold in the last 30 days.
- **Low-stock alerts:** active products with 5 or fewer in stock, with a quick restock box.
- **Today's orders** list showing only your items.

### Bulk product upload (Vendor → Bulk upload)
- Upload a `.csv` or `.xlsx` file (max 500 products, 2 MB). Download the CSV template from the same screen.
- Columns: `name`, `category`, `price` (required), `stock`, `description`. Header names are matched loosely (e.g. `qty` works for stock). CSV files may use commas or semicolons.
- **Check file** shows a row-by-row preview and changes nothing. **Import products** then saves the valid rows; rows with problems are reported with their row number.
- Options: skip or update products whose name already exists in your shop, and create unknown categories automatically.
- Images are not part of the upload; add them afterwards via My products → Edit.

### Shop profile (Vendor → Shop profile)
- Logo, banner, short description, opening time/closing time (hours past midnight are supported), open days and delivery radius, with a live preview.
- Customers see a **Shops** row at the top of the Shop tab with each shop's card (open/closed now, hours, radius). Tapping a card shows only that shop's products.
- The opening hours and delivery radius are **informational for now**: they are displayed to customers but not enforced at checkout.

### Setup notes
- Run `npm install` in `backend/` again: a new dependency, `exceljs`, reads `.xlsx` files.
- New API routes: `GET /vendor/dashboard`, `GET|PUT /vendor/shop`, `GET /shops`, `POST /products/bulk`, `GET /products/bulk/template`, and a `vendor` filter on `GET /products`.

---

## Fixes in this version (v9.1)
- **Server stability:** errors inside async routes are now caught and returned as clean API errors (before, a bad request such as a malformed id could hang the request or crash the server). Upload problems (wrong file type, file too large) now answer with a clear 400 message.
- **Startup checks:** the server stops with a clear message if `MONGO_URI` or `JWT_SECRET` is missing, and the uploads folder is always `backend/uploads` no matter where you start the server from.
- **CORS:** in development any `localhost` / `127.0.0.1` port is accepted (Vite switches to 5174 when 5173 is busy); in production set `CLIENT_URL` (comma-separate several sites if needed).
- **First admin:** new `npm run create-admin` script (see Quick start).
- **Sign-up:** a customer who signs up without choosing a role is no longer marked "pending approval"; email format and vendor shop name are validated.
- **Admin overview:** the *Pending approvals* count now includes delivery partners, matching the list it opens.
- **Products:** category names are saved in their proper spelling (so category counts and the "category in use" check stay correct), stock must be a valid number, image uploads are cleaned up when a save fails, and a replaced product image no longer stays on disk.
- **Orders:** order totals are rounded to 2 decimals (no more `0.30000000000000004`).
- **Session expiry:** if a saved login expires, the app returns to the login screen instead of showing a dashboard where every action fails.
- **Customer shop:** product stock counts refresh after an order is placed.
- Fonts (DM Sans, Manrope, Noto Sans Devanagari) are now actually loaded; Vite is pinned to port 5173.

## Delivery slots and charges (v9.5)
- **Slots:** at checkout the customer must pick a two-hour window (8-10 am ... 6-8 pm) for today or tomorrow. Windows that start sooner than the lead time (default 60 min) are hidden; an admin can cap orders per slot. The chosen slot is shown on the order.
- **Fees:** delivery is free when the items total (before coupons) reaches the free-delivery amount; otherwise base fee + extra fee per additional shop. Defaults: Rs 30 base, Rs 15 per extra shop, free above Rs 500. The cart shows the fee and "add Rs X for free delivery".
- **Admin:** *Delivery* tab edits the fee amounts, free-delivery amount, slot capacity and lead time. Orders keep the rules they were placed under; if a shop later marks items unavailable the fee can only go down.
- Distance-based fees are not included: the app has no customer/shop map coordinates. Fees use order value and number of shops.

## Low-stock alerts and best sellers (v9.5)
- When an order takes one of a shop's items down to its alert level (default 5, the shop can change it on the dashboard) the shop gets a notification; another one arrives when the item hits zero (also by email/SMS). Alerts fire once when the level is crossed, not on every order.
- The dashboard's **Best sellers this week** lists the shop's top 10 products over the last 7 days by units sold. The low-stock panel uses the shop's own alert level and still has quick restock boxes.

## Product sizes and sold by weight (v9.7)
- **Sizes:** a vendor can add other sizes of the same item (500 g, 1 kg, 2 kg...) when creating a product (*Other sizes*) or later with **Add size** on a product. Each size has its own price, old price and stock. Customers see one product card with size buttons. Name, description, category and picture are shared by all sizes (editing one updates the others).
- **Sold by weight:** tick *Sold by weight* on a product, set the unit (kg) and the smallest amount (0.25, 0.5 or 1). The price is per unit, the customer adds in steps (e.g. 0.25 kg) and stock is counted in the same unit. Orders show the weight (e.g. "Tomato - 1.5 kg").
- Reviews and stock alerts are per size. Bulk upload does not have a unit column yet; add sizes in the app.

## Featured, deal of the day and flash sales (v9.8)

Builds on the old-price (MRP) badges: a flash sale simply shows the regular price crossed out with the new "% OFF" badge.

**Customers** (Shop tab, above "Buy again"): ⚡ *Flash sale* row with a live countdown on every card, ☀️ *Deal of the day* (ends at midnight India time), 📌 *Top picks* (pinned products) and 🔥 *Deals* (every discounted product, biggest % off first, with *See all*). A *Deals* tab sits next to *All* in the category bar. Pinned products also come first in the normal product list and on a shop's page. The cart shows when a flash price ends, and cart prices are refreshed from the server so a sale that started or ended while an item sat in the cart is never charged at a stale price.

**Vendors** (Vendor → My products → **Promote**) and **admin** (Admin → All products → **Promote**, any product):
- **Featured:** pin to the top. Admin pins come before vendor pins; a vendor cannot unpin what the admin pinned. Limits: 6 per vendor, 20 for the admin.
- **Deal of the day:** valid for today (India time) and switches itself off at midnight. Limits: 3 per vendor, 6 for the admin; the admin's come first.
- **Flash sale:** a price below the regular price, 1 h to 7 days, started now or scheduled up to 30 days ahead. The regular price is never edited: when the sale ends it simply applies again. Raising the regular price to the flash price or above ends the sale.

**How the price is decided:** `backend/src/utils/deals.js` is the single source of truth (`effectivePrice`). The shop, price filters and price sort, the cart quote, coupons and checkout all use it, and the order stores the price paid at that moment.

**API:** `GET /api/products/deals` (public: `flash`, `dealOfDay`, `featured`, `deals`, `serverTime`, `dealEndsAt`), `PATCH /api/products/:id/promo` (vendor for own products, admin for any) with `{ featured?, dealOfDay?, flash?: { price, hours | endAt, startAt? } | null }`. `POST /api/orders/quote` now also returns live `prices`.

**Check the price rules:** `cd backend && npm run test:deals` (no database needed).

**Upgrading:** no migration needed. New fields default to "not promoted". Texts are available in English, Marathi and Hindi (`frontend/src/i18n.deals.js`).

## v14 – Dashboard restyle
Admin and Vendor dashboards now use a shared layout: dark sidebar with collapsible groups and badges, breadcrumb, and data tables
(Filters button, search, sortable columns, coloured status pills, "Show from X to Y in N records" footer, pagination).
New files: `frontend/src/components/DashShell.jsx`, `DataTable.jsx`, `frontend/src/i18n.shell.js` (en/mr/hi).
Admin tables: vendors, users, categories, products. Vendor tables: products, marketplace. Backend unchanged.

## Pickup OTP: partner ↔ shop handover (v15)

The delivery used to start with a single "I collected it" tap. It now needs the **shop to confirm** the handover with a one-time code, just like the customer confirms the delivery with their OTP.

**Flow**
1. The order is packed and a partner has accepted it. The partner goes to the shop and taps **"I'm at the shop: send OTP"** (Delivery → My deliveries).
2. A 4-digit code appears **on the partner's phone**. The shop gets a **"Delivery partner at your shop"** request at the top of its dashboard (plus a bell/SMS notification).
3. The partner reads the code out; the shop types it in and taps **Confirm handover**. The code is never shown to the shop, so only a partner who is really at the counter can supply it.
4. When every shop in the order has confirmed (an order from two shops needs two codes, one per shop), the order goes **out for delivery** and the customer receives the delivery OTP as before.
5. At the door the partner enters the customer's OTP and confirms the cash (unchanged).

**Rules:** a code is valid for 30 minutes, allows 5 wrong tries, and the partner can send a new one every 30 seconds (8 per shop per order). A code from an earlier partner is void if the order is reassigned. The generic `PATCH /orders/:id/status` can no longer start a delivery for a partner (Admin can still move an order forward manually).

**Screens:** the partner's active deliveries show a *Pickup → Deliver → Done* step bar; shops and Admin see the pickup status on each packed order ("waiting for a partner", "partner on the way", "handed over", "2 of 3 shops confirmed").

**API:** `POST /api/orders/:id/pickup/send-otp` (partner, `{ vendor? }`), `POST /api/orders/:id/pickup/confirm` (shop, `{ otp }`). The old `POST /api/orders/:id/pickup` is removed. Texts: English, Marathi, Hindi (`frontend/src/i18n.pickup.js`).

**Check the rules:** `cd backend && npm run test:pickup` (no database needed). No migration needed.

## Product names in English, Marathi and Hindi (v16)

When a vendor adds a product, its name is saved in all three languages (for example **sugar - साखर - चीनी**). Customers see the name in the language they selected, with the other two underneath in small text. Search finds a product by its name in any language (typing "साखर" or "चीनी" finds Sugar).

**For vendors:** under *Product name* the form shows three boxes (English, मराठी, हिन्दी). They fill themselves in while you type (also when you type the name in Marathi or Hindi). Correct any of them by hand: a box you have edited is never overwritten. Sizes of one product share the same names. Bulk upload (CSV/Excel) fills the names automatically for new products.

**How the names are found** (`backend/src/utils/productNames.js`): 1) what the vendor typed or corrected, 2) a built-in dictionary of about 150 common grocery items (works offline, no setup), 3) optionally Google Cloud Translation if `GOOGLE_TRANSLATE_API_KEY` is set in `backend/.env`, 4) otherwise the name stays as typed. Brand words are kept as typed ("Tata Salt" becomes "Tata मीठ" / "Tata नमक"). To add more items, add a line `english | marathi | hindi` to the list at the top of that file.

**Where it shows:** product cards, cart, order lists (the customer's, the shop's, Admin's and the delivery partner's), pickup requests, the vendor dashboard and the product tables. Each order stores the item names in all three languages at the time of purchase, so old orders keep reading correctly.

**Existing products:** they keep working with their typed name. To add the other languages to them, run `cd backend && npm run backfill:names` (shows what it would change) and then `npm run backfill:names -- --apply`; or just edit a product. Check the dictionary with `npm run test:names`.

API: `GET /api/products/translate-name?name=` (vendor/admin) previews the three names; `POST/PATCH /api/products` accept `nameEn`, `nameMr`, `nameHi`; products and order items carry `nameI18n: { en, mr, hi }`.

## Payment receipts (v17)

A receipt is created **automatically for every purchase**, the moment the order is placed. Payment is Cash on Delivery, so the receipt follows the money:

| When | Receipt shows |
|---|---|
| Order placed | **Order receipt, PAY ON DELIVERY** with the amount due |
| Partner collects the cash (order delivered) | the same receipt becomes the **Payment receipt, PAID** with the payment date |
| Order cancelled | **Cancelled**, nothing to pay |

- **Number.** `GD-20261129-AB12CD` = purchase date (India time) + the order's short id, so it matches *Order #AB12CD*. It is fixed when the order is placed and never changes. Orders from before this version get a number of the same kind on demand.
- **Contents.** Seller, customer, delivery address and slot, every item (in the customer's language, with the shop name and weight/unit), items total, coupon, reward points, delivery fee, total, payment method and status, and an approved refund if there is one. Items a shop could not supply are struck through and not charged. The receipt is always built from the order as it is now, so it stays correct when the total changes.
- **In the app.** The receipt opens by itself right after checkout. Every order in *My orders* has a **Receipt** button (Admin has it too, in the order list). **Print / Save as PDF** uses the browser's print dialog and shows only the receipt; the receipt number becomes the PDF file name.
- **By email.** The customer is emailed the receipt when the order is placed and the PAID receipt when it is delivered, in their language (English / Marathi / Hindi). It follows the customer's email setting in the notification bell. Without SMTP settings the email is printed in the server console, like the other emails.
- **Seller details.** Optional lines at the top of every receipt: set `BUSINESS_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_PHONE` and `BUSINESS_GSTIN` in `backend/.env` (see `.env.example`). Only what you set is printed.
- **Privacy.** `GET /api/orders/:id/receipt` answers only the customer who owns the order and Admin (never shops or delivery partners), with `no-store` caching.

**Not included.** This is a receipt, not a GST tax invoice: it does not split tax, HSN codes or invoice series. If you need legally valid GST invoices, add your GSTIN above and ask for a tax-invoice format with the tax rates per product.

Files: `backend/src/utils/receipt.js` (numbering, receipt data, email text), `backend/src/utils/receiptMail.js`, `GET /orders/:id/receipt` in `orderRoutes.js`, `frontend/src/components/ReceiptModal.jsx`, `frontend/src/i18n.receipt.js`. Check the rules with `npm run test:receipt` in `backend` (no database needed).


## Vendor dashboard (blue theme) and shop documents (v20)

**Vendor dashboard.** New look: white sidebar with a blue active item, page-search box, greeting, KPI cards (the "To pack" card is the highlight), orders donut, stock-level chart (light bar = alert level, dark bar = current stock), live deliveries, a searchable/filterable stock table with quick stock update, 7-day sales and best sellers. On phones the sidebar becomes a menu and a bottom tab bar appears. The shop's pickup-code box (`PickupRequests`) is unchanged and stays at the top.

**Shop documents (vendors).** Sidebar: *My shop → Shop documents*. A new shop can upload them even while it waits for Admin's approval (the page shows under the "waiting for approval" notice).
- Documents: Shop licence, FSSAI licence (with expiry date), Owner ID proof, Shop photo (photos only) are **required**; GST certificate is optional.
- Files are private (same storage as partner KYC): JPG/PNG/WEBP/PDF up to 5 MB, real file type checked, only the owner and Admin can open them.
- Admin: *People & KYC → Vendors* now has a **Documents** column and a **Review documents** button. Approve a document, or send it back with a reason; the shop gets a notification (English / Marathi / Hindi). The Vendors menu item shows how many shops have documents to review.
- Status: incomplete / to review / sent back / expired / verified. It is shown to Admin and the vendor and **does not block selling**; Admin still decides the shop approval. (To make approval depend on it, check `shopVerification(user).status === "approved"` in `PATCH /admin/approve/:id`.)

API: `GET /api/shop-docs`, `POST /api/shop-docs/:kind`, `GET /api/shop-docs/:kind/file` (vendor); `GET /api/admin/vendors/:id/documents`, `GET .../documents/:kind/file`, `PATCH .../documents/:kind` `{decision, note}` (admin). Rules: `cd backend && npm run test:shopdocs`. No migration needed.

## Checkout: required delivery slot, address re-checks, helpful messages (v21)

**Slot selection is required.** Nothing is picked for the customer any more: they choose a delivery window themselves, the heading is marked required (*), and a calm hint says "Choose a time window below. Your order can't be placed without one." The order is never sent without a slot.

**What happens when something is missing.** Tapping *Place order* no longer fails silently or with a message far up the page. The problem is shown right next to the thing to fix (red outline + message at the slot picker or address box), the page scrolls there and the keyboard focus moves to it. A hint above the button says what is still needed before the customer even taps. Order of checks: cart → address → slot.

**Slots are re-checked, so a stale choice can't slip through.** The list is refreshed when the cart opens, every minute while it stays open, whenever the delivery address changes (a small "✓ Slots checked for Home" line confirms it), and once more right before the order is sent. If the chosen slot has meanwhile filled up or got too close to its start time, it is cleared with a clear message ("Your selected slot (Today, 6 – 8 pm) is no longer available. Please choose another.").

**Empty slot list explains itself:** "No delivery slots are open right now. Deliveries run 8 AM to 9 PM, and a slot closes 60 minutes before it starts…" or "All upcoming slots are full…" (the server tells the cart which, via `reason` on `GET /api/orders/slots`).

**Server side:** `POST /api/orders` now names the field that is wrong (`field: "slot" | "address" | "cart"`, plus `code: "missing" | "gone" | "full"` for slots) and splits the old combined message into specific ones ("Your cart is empty", "Please select or enter a delivery address", "That delivery slot is no longer available…"). The customer's cart shows the message at the right place.

**Not included:** shops only have a text address and a radius (no coordinates), so slot or delivery availability is not blocked by distance. Adding that needs shop locations.

**Check the rules (no database or browser needed):** `cd backend && npm run test:slots` and `cd frontend && npm run test:checkout` (the second one includes the saved *Home* address cases, new-address cases, and a slot that goes stale). Texts: English, Marathi, Hindi (`frontend/src/i18n.checkout.js`).

## Editable footer (admin)
Admin panel > Settings > **Footer content** lets the admin change the storefront footer without code: the Categories grid,
the Trending / Popular Searches sections (headings, rows and terms) and the Cities list. One entry per line.
Content is stored in the `Settings` collection (key `footer`); until the admin saves, the built-in defaults in
`backend/src/utils/footer.js` are shown. Public read endpoint: `GET /api/search/footer`. Admin endpoints:
`GET/PUT/DELETE /api/admin/settings/footer` (DELETE resets to defaults).

## Editable bottom footer (admin)
Admin panel > Settings > **Footer links** edits the very bottom of the shop: company name, FSSAI number, social icons,
Google Play / App Store links and the link columns (add, remove, reorder; each link can open a text pop-up, a web address,
the home page, Customer Support, or the vendor / delivery-partner sign-up). Stored in `Settings` (key `sitefooter`);
until saved, the built-in footer from `frontend/src/footerLinks.js` is shown. Public read endpoint: `GET /api/search/site-footer`.
Admin endpoints: `GET/PUT/DELETE /api/admin/settings/site-footer`. Only https://, http://, mailto: and tel: addresses are accepted.

## Advertisements (admin -> customer shop)
Admin panel > Sales & offers > **Advertisements**: create shop ads (trending shops) and product ads, each with headline, short line,
tag (e.g. Trending), optional picture, optional start/end time, order and an on/off switch. Customers see them in the
**Advertisement** strip at the top of the shop tab: it rotates every 5 seconds (pauses on hover, off for reduced-motion users) and
tapping opens that shop or searches that product within the shop. An ad is hidden automatically when it is paused, outside its dates,
its shop is not approved/active or has no products, or its product is hidden/expired. The admin list shows taps per ad.
Backend: model `Advertisement`, routes `GET /api/ads` (public feed, optional `?area=`), `POST /api/ads/:id/click`,
and admin `GET /api/ads/admin/all`, `POST|PATCH|DELETE /api/ads/admin[/:id]`.

## Batch & expiry management

Vendors record each delivery as a batch (batch number, manufacturing date, expiry date, quantity, optional cost) under **Catalog > Batches & expiry**. Admin sees every shop's batches.

- **FEFO selling**: orders take stock from the earliest-expiring, non-expired batch first. Each order line remembers which batches it used (shown to vendor/admin; "Orders" on a batch lists them for recalls).
- **`Product.stock` is still the number the shop uses.** Batches are a ledger on top of it. Products with batches get their expiry date from their soonest sellable batch, so the existing hide-expired rules keep working.
- **Alerts**: a notification (in-app, plus the external channels) is sent once per batch when it is within 7 days of expiry, and when a batch expires. A sweep runs every 10 minutes; expired batches leave stock automatically and are never restocked by cancellations or returns.
- **Write-off** (expired / damaged / other) takes units out of stock and is logged. A batch can be deleted only if nothing was sold from it.
- **Existing stock**: tick "already in my stock count" when adding a batch so units are not counted twice. The dashboard shows how many products still have stock outside any batch.
- API: `/api/batches` (list, `/summary`, create, edit, `/:id/writeoff`, delete, `/:id/orders`). Rules check: `npm run test:batches`.

## Profit & margin calculator (vendor)
Vendors can save a **private cost price** for every item and see the profit and margin on it.

- **Product form**: a *Cost price* field with a live calculator underneath. It shows profit per unit, margin % and markup %, warns when the price is below cost or the margin is thin (under 10%), and can suggest the selling price for a wanted margin. Extra sizes can have their own cost.
- **My products** list: a *Cost & profit* column (cost, profit per unit, margin badge, flash-sale-below-cost warning).
- **Profit & margin** tab (under *Sales & offers*): for the last 7 / 30 / 90 days, the estimated profit, sales, average margin and a table per item with cost, selling price, profit/unit, margin, units sold and estimated profit. Costs can be filled in right in the table. A **quick calculator** works out profit for a quantity, or the price to charge for a wanted margin or markup.
- **Bulk upload**: an optional `cost` column (also `cost price`, `purchase price`, `buying price`, `cp`). The template has it.

How the numbers work: `profit = selling price - cost`, `margin = profit / selling price`, `markup = profit / cost`. *Estimated profit* of what was sold = sales (what customers really paid) minus cost x units sold, using the cost price saved **today**. Items without a cost price are left out of profit and margin and are counted separately, so a missing cost never makes the shop look better or worse than it is.

**Privacy**: the cost price never leaves the vendor's own screens. It is `select:false` in the product schema, removed from the public product listing, and stripped by `withDeal()` unless the vendor's own list asks for it. Other shops and the admin do not see it.

API: `GET /api/vendor/profit?days=7|30|90`; `costPrice` is accepted by `POST /api/products`, `PATCH /api/products/:id` and `POST /api/products/:id/variant` (blank removes it). `GET /api/products/mine` returns each product with a `profit` block.

Test: `npm run test:profit` (formulas, privacy, bulk column, and that the screen formulas in `frontend/src/profit.js` match the server's).

## Price-drop alerts
Customers tap *Alert me if price drops* on an in-stock product. The price they see becomes the price to beat; a job checks every 2 minutes (`utils/priceAlerts.js`) and tells them in the bell (and by SMS / e-mail if allowed) when the live price, a running flash sale included, is at least ₹1 lower. Prices that rise are remembered quietly so the next drop is announced too. Back-in-stock alerts (*Notify me*) already existed for sold-out products. Tests: `npm run test:pricealerts`.

## Order issue reporting
A customer can report **a missing item, a damaged product, a wrong product or a late delivery** from *My orders → Report a problem*, with up to 4 photos (damaged and wrong products need at least one).
- **When:** item problems within 3 days of delivery; a late delivery once the order is 10 minutes past its promised time (the delivery slot, else the estimate), while it is on its way or after it arrived late.
- **Who answers:** item reports go to the shop that sold the items (two shops = two reports). A late delivery has no shop; **Admin** answers it.
- **Answers:** send a replacement, say sorry, agree a refund, or reject with a reason. A shop can only *agree* a refund; **Admin records the amount** (up to the value of the items, or the delivery fee for a delay), as with returns. If a shop says no, the customer can *Ask Admin to review* once and Admin can overrule it. The customer can withdraw a report nobody has answered.
- **Privacy:** photos are stored in `backend/uploads/private/` and only the customer, that shop and Admin can open them; the real file type is checked from the first bytes.
- **Messages:** every step goes to the right people in the bell (and SMS / e-mail for the customer's outcomes) in English, Marathi and Hindi.
- Code: `models/OrderIssue.js`, `utils/issues.js` (rules), `routes/issueRoutes.js` (`/api/issues`), `IssueReportModal.jsx`, `IssuesPanel.jsx`. Tests: `npm run test:issues`, `npm run test:issueroutes` (backend, runs the real routes against in-memory stand-ins for MongoDB) and `npm run test:issues` in the frontend (translation coverage).


## Help assistant (auto-reply chatbot)
The floating **Help** button opens a panel with an **Ask** tab: a chat that answers automatically from the FAQ, in the person's language (English, हिन्दी, मराठी, and common Hinglish words), limited to their role (customer, vendor, delivery partner, admin, guest). It suggests starter questions and related questions, understands greetings/thanks, and when it cannot answer it shows the support email/phone (`VITE_SUPPORT_EMAIL` / `VITE_SUPPORT_PHONE`). It runs entirely in the browser: no server, no AI service, nothing typed is sent anywhere.
- Add or change answers in `frontend/src/i18n.help.js` (the same FAQ powers the FAQ list and the bot).
- Add words people type for a topic in `KEYWORDS` in `frontend/src/helpBot.js`.
- Test: `npm run test:helpbot --prefix frontend` (part of `npm run check`).

## Platform commission (Admin -> Sales -> Commission)
ApnaKart can keep a commission from every shop's sales.
- **Admin sets the default** (switch On/Off, a % of item value and an optional flat fee per order per shop) and can give any shop **its own rate** (*Set rate*; empty = default).
- **How it is worked out:** per shop, on each delivered order: `item value (live items, minus that shop's own coupon) x percent + flat fee`, never more than the sale. Platform coupons and reward points do not reduce it. The amount is **fixed when the order is delivered** (`order.commissions`), so changing the rate never changes past orders. An order whose refund Admin approved keeps no commission. Orders delivered before this feature carry none.
- **Report:** per shop for this month / last 30 days / all time / custom dates: orders, sales, commission, what the shop receives, plus the orders behind each number. The Overview shows total commission earned.
- **Vendors** see their own rate and commission in *Sales -> Commission* (read only).
- API: `GET/PUT /api/admin/settings/commission`, `PUT /api/admin/vendors/:id/commission`, `GET /api/admin/commission?from=&to=`, `GET /api/admin/commission/vendors/:id/orders`, `GET /api/vendor/commission`. Rules live in `backend/src/utils/commission.js`; test: `npm run test:commission --prefix backend`.
- Payments between ApnaKart and shops (settling the net amount) are not recorded in the app yet.

## Fraud and suspicious-activity alerts (Admin -> Main -> Fraud alerts)
Unusual orders, suspicious accounts and coupon abuse are flagged for Admin to review. **Nothing is blocked automatically**: a flag is only a prompt, and Admin decides.
- **When it runs:** right after every order is placed (order size, brand-new account, many orders in a short time) and in a background scan every 10 minutes (behaviour over the last days). Sign-in lock-outs after repeated wrong passwords are flagged too. High-risk flags also ring the admin's bell.
- **What is flagged:** unusually large orders; an order far above the customer's usual; a big order from a brand-new account; many orders in a short time; many accounts ordering to one address; a coupon used again and again; coupon orders cancelled repeatedly; one coupon used by accounts that share an address or phone; repeated cancellations; repeated refund requests; one phone number on several accounts; repeated failed sign-ins; and the delivery OTP entered wrongly again and again.
- **Payments:** customers pay cash on delivery, so "failed payments" show up as wrong delivery OTPs, repeated cancellations and repeated refund requests.
- **Review:** each flag shows why it was raised, the account, the order and the customer's history. Admin can *Mark reviewed*, *False alarm*, *Block account* (the person is signed out everywhere and cannot log in; reversible with *Unblock account*) or *Reopen*. A closed flag only comes back if the behaviour clearly gets worse.
- **Tuning:** *Detection rules* at the bottom of the screen sets every limit (or switches detection off). Defaults are in `backend/src/utils/fraudRules.js`.
- API (admin only): `GET /api/admin/fraud/flags|summary|settings|users/:id`, `PATCH /api/admin/fraud/flags/:id`, `POST /api/admin/fraud/flags/:id/block`, `POST /api/admin/fraud/users/:id/unblock`, `POST /api/admin/fraud/scan`, `PUT /api/admin/fraud/settings`. Test: `npm run test:fraud` in `backend` and `frontend`.
- Rules are heuristics and will sometimes flag honest customers (for example a large family ordering for a party, or flatmates sharing an address): that is why a person reviews each one.
#   A p n a K a r t  
 #   A p n a K a r t  
 