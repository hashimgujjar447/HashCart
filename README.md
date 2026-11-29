# 🛒 HashCart — Enterprise Multi-Vendor E-Commerce Platform

HashCart is a high-performance, distributed, enterprise-grade multi-vendor e-commerce platform architected as a modular **Nx Monorepo**. It is powered by decoupled **Node.js/Express** microservices, modern server-rendered frontends on **Next.js 15/16 (App Router)**, distributed in-memory caching and session state with **Redis**, event-driven asynchronous streaming via **Apache Kafka**, cloud-hosted document persistence on **MongoDB Atlas** managed through **Prisma ORM**, media asset delivery with **ImageKit CDN**, and global payment processing powered by **Stripe Connect**.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Clients["Frontend Applications"]
        UserUI["Customer Storefront (user-ui)<br/>Port: 3000<br/>Next.js App Router • Tailwind CSS • Zustand"]
        SellerUI["Merchant Portal (seller-ui)<br/>Port: 3001<br/>Next.js App Router • Recharts • TipTap"]
    end

    subgraph Gateway["API Gateway Layer"]
        APIGateway["Reverse Proxy (api-gateway)<br/>Port: 8080<br/>Rate Limiting • CORS • Cookie Forwarding • Health Checks"]
    end

    subgraph Microservices["Backend Microservices Layer"]
        AuthService["Auth, Chat & Notifications (auth-service)<br/>Port: 6001<br/>JWT Auth • OTP • Socket.io • Chat • Notifications • Addresses"]
        ProductService["Catalog & Products (product-service)<br/>Port: 6002<br/>Product CRUD • Live Search • Filters • Offers • Discounts"]
        OrderService["Checkout & Orders (order-service)<br/>Port: 6004<br/>Redis Sessions • Stripe • Order Splitting • Nodemailer Emails"]
        KafkaService["Analytics Worker (kafka-service)<br/>Consumer Daemon • User & Shop Insights Aggregator"]
    end

    subgraph StorageInfra["Data & Cloud Infrastructure"]
        MongoDB[("MongoDB Atlas<br/>Prisma ORM")]
        RedisDB[("Redis Cache & Pub/Sub<br/>Cart, Sessions & Live Alerts")]
        KafkaCluster["Apache Kafka<br/>Event Bus (users-event)"]
        StripeAPI["Stripe API<br/>PaymentIntents & Webhooks"]
        ImageKitCDN["ImageKit CDN<br/>Avatars & Product Media"]
        SMTPMailer["SMTP / Nodemailer<br/>OTP & Order Emails"]
    end

    UserUI -->|REST API Requests| APIGateway
    SellerUI -->|REST API Requests| APIGateway
    UserUI <-->|Socket.io Realtime| AuthService
    SellerUI <-->|Socket.io Realtime| AuthService

    APIGateway -->|/auth, /shop, /chat, /notifications| AuthService
    APIGateway -->|/product| ProductService
    APIGateway -->|/order| OrderService

    AuthService --> MongoDB
    AuthService --> RedisDB
    AuthService --> ImageKitCDN
    AuthService --> SMTPMailer

    ProductService --> MongoDB
    ProductService --> RedisDB
    ProductService --> ImageKitCDN

    OrderService --> MongoDB
    OrderService --> RedisDB
    OrderService --> StripeAPI
    OrderService --> SMTPMailer

    UserUI -.->|Tracking Events| KafkaCluster
    KafkaCluster --> KafkaService
    KafkaService --> MongoDB
```

---

## 📁 Monorepo Directory Structure

```
d:/MultiVendorEcommerce/
├── apps/
│   ├── api-gateway/           # Port 8080 - Central reverse proxy, rate-limiting & CORS
│   ├── auth-service/          # Port 6001 - Auth, OTP, Socket.io Chat, Notifications, Addresses
│   ├── product-service/       # Port 6002 - Product CRUD, Live Search, Offers, Discount Codes
│   ├── order-service/         # Port 6004 - Redis Checkout Sessions, COD & Stripe, Order Emails
│   ├── kafka-service/         # Kafka consumer processing real-time user & merchant analytics
│   ├── user-ui/               # Port 3000 - Customer marketplace, live chat, bell alerts & profile
│   └── seller-ui/             # Port 3001 - Merchant portal, live inbox, alerts, payments & analytics
├── packages/
│   ├── components/            # Shared UI component primitives
│   ├── error-handler/         # Centralized error classes (AuthError, ValidationError, NotFoundError)
│   ├── libs/                  # Global shared Prisma database client & ImageKit helpers
│   ├── middleware/            # Shared Express authentication & validation middlewares
│   ├── redis/                 # Global Redis client configuration & Pub/Sub singleton
│   ├── rich-text-editor/      # TipTap WYSIWYG rich text editor for seller descriptions
│   └── utils/                 # Shared Nodemailer templates (email/), Notification Pub/Sub (notifications/), Kafka
└── prisma/
    └── schema.prisma          # Unified MongoDB schema (Users, Sellers, Shops, Products, Orders, Reviews, Chat, Notifications)
```

---

## ⚡ Ports & Network Routing Matrix

| Service | Port | Endpoint Prefix | Core Responsibility |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `8080` | `http://localhost:8080` | Reverse proxy routing, rate-limiting, CORS, cookie forwarding |
| **Auth Service** | `6001` | `/auth`, `/shop`, `/chat`, `/notifications` | Accounts, OTP, addresses, ImageKit avatars, Socket.io server, Chat & Notifications |
| **Product Service** | `6002` | `/product` | Product catalog, live search, categories, flash deals, discount coupons |
| **Order Service** | `6004` | `/order` | Payment sessions, Stripe PaymentIntents, multi-vendor splitting, transactional emails |
| **Kafka Service** | *Daemon* | *Internal* | Consumes `users-event` topic, persists visitor and shop analytics |
| **User UI** | `3000` | `http://localhost:3000` | Customer storefront, search, cart, checkout, tracking, live chat, bell alerts & profile |
| **Seller UI** | `3001` | `http://localhost:3001` | Merchant dashboard, products, analytics, fulfillment, live inbox, bell alerts & payments |

---

## ✨ Features & Implementation Details

### 1. 🛍️ Customer Storefront (`user-ui`)
- **Responsive Layouts**: Designed for mobile, tablet, laptop, and ultra-wide screens:
  - **4-Column Grid on Laptops/Desktops**: Spacious ~300px balanced card widths for optimal browsing.
  - **Single Column on Mobile**: Full-width cards with clean spacing.
  - **Transparent Scrollbars**: Zero visible scrollbars across the entire application (`scrollbar-width: none`).
- **Dynamic Hero Banner**: Auto-advancing slides with responsive flex-row action buttons and trust badges.
- **Featured Shops Snap Carousel**: Mobile horizontal swipeable carousel with smooth navigation arrows.
- **Product Card & Quick View Modal**:
  - Interactive eye button (`👁️`) opens a comprehensive Quick View modal.
  - **React Portal (`createPortal`)**: Directly mounted to `document.body`, preventing CSS transform/overflow clipping.
  - Features high-resolution image zoom, thumbnail carousel, seller info with chat shortcut, size/color chips, quantity stepper, and Wishlist toggling.
  - Escape key listener and body scroll lock.
- **Search & Filtering**:
  - **Param-Driven Live Search**: Debounced search updating URL query parameters (`/products?search=...&category=...`).
  - Category, sub-category, price range, and rating filters with count indicators.
- **Cart & Wishlist Engine**:
  - Zustand-powered client store synchronized with backend Redis sessions.
  - **Protected Cart Gate (`LoginRequiredModal`)**: Unauthenticated users are prompted with a sleek modal before adding items.
  - **Cart Page UI**: Mobile-friendly item cards separating subtotal, quantity stepper, and remove action without squishing.
  - **Promo Code Validation**: Instant promo code verification (e.g. `DISCOUNT10`, `SAVE10`).
- **Dual Payment Checkout**:
  - **Cash on Delivery (COD)**: 1-click instant order placement.
  - **Stripe Online Card**: Secure Stripe PaymentIntents with test card verification.
- **Live Order Tracking Stepper**:
  - Interactive timeline showing `Order Placed` ➔ `Processing` ➔ `Shipped` ➔ `Delivered`.
  - Responsive **Vertical Timeline on Mobile** (`sm:hidden`) and horizontal stepper on desktop.
  - Cancelled order state with date badge and inventory restoration alert.
- **Customer Profile, Inbox & Address Book**:
  - User details update with ImageKit avatar photo change and truncated email display preventing mobile overflow.
  - **Synced Profile Inbox Tab (`/profile?tab=inbox`)**: Displays live seller conversations via `/chat/user-conversations` + Socket.io; clicking any store opens `/inbox?shopId=...`.
  - Full delivery address management (Add, Edit, Delete, Set Default) with responsive modal.

---

### 🌟 Verified Buyer Reviews & Rating Engine
HashCart implements a production-grade, anti-fake review system with zero tolerance for unverified feedback:
- **Strict Anti-Fake Verification Guard**:
  - The backend queries MongoDB for the authenticated user's order history to verify whether an order containing the target `productId` or `shopId` exists with status **`Delivered`** or **`Completed`**.
  - Any review submission attempt without a delivered order is rejected with HTTP `403 Forbidden`.
  - Customers cannot review products they have cancelled, refunded, or only placed in `Pending`/`Processing` states.
- **Dual UI Entrypoints for Shoppers**:
  1. **My Orders Dashboard (`/profile?tab=orders`)**:
     - Whenever an order transitions to `Delivered`, each line item reveals an individual **`★ Review`** button, accompanied by a primary **`★ Rate & Review Product`** button at the footer of the order card.
     - Clicking the button opens the modal pre-configured with that order's vendor and product metadata.
  2. **Single Product Details Page (`/product/[slug]`)**:
     - Automatically invokes `GET /auth/check-review-eligibility` on page load.
     - **Eligible Verified Buyer**: Prominently renders an active **`Write a Verified Review`** button (or **`Update Your Review`** if already submitted).
     - **Unauthenticated Visitor**: Displays a clean **`Sign In to Review`** button redirecting with return URL.
     - **Logged-In Non-Buyer / Non-Delivered**: Displays a locked trust badge: **`🔒 Requires a completed delivered order`**.
- **Interactive Review Modal (`WriteReviewModal`)**:
  - Dynamic 1-to-5 star rating selector with live hover feedback and descriptive labels (`1 Star — Poor quality` up to `5 Stars — Excellent! Outstanding product & store`).
  - Comment validation requiring descriptive feedback (minimum 3 characters).
  - **Review Upsert Mechanism**: Users can update their past review; edits seamlessly update existing records rather than duplicating.
- **Automated Rating Aggregation**:
  - Upon submission, the backend triggers an automatic aggregation over all `shopReviews` records for that vendor.
  - Recalculates the shop's weighted average rating and updates the `shops.ratings` and `products.ratings` fields in MongoDB in real time.
- **Client-Side Review Analytics & Filtering**:
  - Displays customer reviews with verified user badges (`✔ Verified Purchase`).
  - Interactive star rating filter chips (`All`, `5★`, `4★`, `3★`, `2★`, `1★`) with live count breakdown.

| Review Endpoint | Method | Auth Required | Purpose |
| :--- | :---: | :---: | :--- |
| `/auth/check-review-eligibility` | `GET` | Yes (JWT) | Queries delivered orders; returns eligibility flag, matched order ID & existing review data |
| `/auth/add-review` | `POST` | Yes (JWT) | Validates delivered order proof, upserts review into `shopReviews`, and recalculates average rating |

---

### 💬 Real-Time Customer-Seller Chat Engine
HashCart includes an end-to-end, bi-directional live messaging system connecting shoppers and store merchants:
- **Prisma Data Layer (`conversations` & `messages`)**:
  - `conversations` binds a customer (`userId`) and merchant (`shopId`) with `@@unique([userId, shopId])`, ensuring a single persistent thread per store.
  - Tracks `lastMessage`, `lastMessageAt`, and dual unread counters (`unreadByUser` and `unreadBySeller`).
  - `messages` records sender type (`user` | `seller`), message text, read state (`seen`), and timestamps.
- **Socket.io Real-Time Pipeline**:
  - Hosted directly on `auth-service` (Port 6001) and proxied through `api-gateway` (Port 8080).
  - Room architecture: `user_{userId}` (customer alerts), `shop_{shopId}` (merchant alerts), and `conv_{conversationId}` (live message feed).
  - Live typing indicator signals (`user_typing` & `user_stop_typing`) with pulsing UI animations.
  - Instant `seen` receipt indicators (`Check` ➔ `CheckCheck`).
- **Buyer Inbox (`user-ui` at `/inbox` & `/profile?tab=inbox`)**:
  - Split-screen desktop / full-screen mobile view with conversation search.
  - **Draft-First Conversations**: Clicking **"Chat with Seller"** (`/inbox?shopId=...`) opens a temporary draft thread immediately so you can start typing right away; empty drafts aren't saved to MongoDB unless you actually send a message.
  - Real-time conversation unread badges, quick starter prompts, and synced threads inside the Profile Inbox tab.
- **Merchant Inbox (`seller-ui` at `/dashboard/inbox`)**:
  - Integrated into the dark dashboard suite.
  - Live customer inquiry list with search by buyer name/email.
  - Real-time message stream with fast reply bar and typing indicators.

| Chat Endpoint | Method | Auth Required | Purpose |
| :--- | :---: | :---: | :--- |
| `/chat/get-or-create` | `POST` | Yes (JWT) | Finds or creates a unique conversation between a user and a shop |
| `/chat/user-conversations` | `GET` | Yes (User) | Fetches all active store conversations for the logged-in customer |
| `/chat/seller-conversations` | `GET` | Yes (Seller) | Fetches all customer inquiries for the merchant's store |
| `/chat/messages/:conversationId` | `GET` | Yes (JWT) | Retrieves chronological message history for a conversation |
| `/chat/send-message` | `POST` | Yes (JWT) | Persists new message, updates unread counters, and triggers Socket broadcast |
| `/chat/mark-seen/:conversationId` | `PUT` | Yes (JWT) | Resets unread count and marks opposing messages as seen |
| `/chat/unread-count` | `GET` | Yes (JWT) | Returns total unread messages count for notification badges |

---

### 🔔 In-App Real-Time Notification Center
HashCart provides a cross-service, database-persisted notification center with live **Redis Pub/Sub ➔ Socket.io** push delivery:
- **Prisma `notifications` Model:** Tracks `recipientType` (`user` | `seller`), `recipientId`, `title`, `message`, `type` (`order` | `review` | `message` | `follow`), `redirectLink`, and `isRead`.
- **Cross-Service Redis Pub/Sub Bridge (`packages/utils/notifications`):** Microservices like `order-service` persist notifications in MongoDB and publish events over `hashcart:notifications`, which `auth-service` (`socket.ts`) relays instantly to connected `user_{id}` and `shop_{id}` rooms (`new_notification`).
- **Event Triggers:** Order placement (buyer + split merchants), order fulfillment updates (`Processing`, `Shipped`, `Delivered`, `Cancelled`), verified buyer reviews, store follows, and first unread chat messages.
- **Buyer & Merchant Header Bells:** Responsive Bell dropdowns in [`user-ui`](file:///d:/MultiVendorEcommerce/apps/user-ui/src/shared/components/notifications/notification-bell.tsx) and [`seller-ui`](file:///d:/MultiVendorEcommerce/apps/seller-ui/src/app/shared/components/notifications/seller-notification-bell.tsx) with `All` / `Unread` filters, single/bulk mark-as-read, delete actions, and deep-link navigation.

| Notification Endpoint | Method | Auth Required | Purpose |
| :--- | :---: | :---: | :--- |
| `/notifications` / `/notifications/seller` | `GET` | Yes (User / Seller) | Fetches latest notifications and unread count |
| `/notifications/mark-read/:id` (`/seller/mark-read/:id`) | `PUT` | Yes (User / Seller) | Marks a single notification as read |
| `/notifications/mark-all-read` (`/seller/mark-all-read`) | `PUT` | Yes (User / Seller) | Marks all notifications for the caller as read |
| `/notifications/:id` (`/seller/:id`) | `DELETE` | Yes (User / Seller) | Deletes a notification record |

---

### 2. 🏪 Merchant Portal (`seller-ui`)
- **Seller Authentication & Shop Setup**: Merchant onboarding, shop name, bio, address, social links, and cover banner.
- **Product Management (CRUD)**:
  - Multi-image uploads via ImageKit.
  - TipTap rich text WYSIWYG editor for product descriptions.
  - Size and color variants, tags, warranty details, and inventory stock tracking.
- **Discount & Coupon Engine**: Create flat and percentage-based promo discount codes with usage limits.
- **Flash Deals & Events**: Schedule time-bounded promotional campaigns with start and end dates.
- **Live Analytics Dashboard**:
  - Real-time shop visits, product views, and cart additions via Kafka event stream.
  - Visual charts showing visitor locations and device breakdowns.

---

### 3. ⚙️ Microservices Backend
- **API Gateway (`api-gateway`)**:
  - Reverse proxy routing incoming client requests to respective services.
  - `express-rate-limit` prevents brute-force and DDoS attacks.
  - CORS with credential forwarding across localhost ports.
- **Auth Service (`auth-service`)**:
  - Dual User & Seller schema models with bcrypt password hashing.
  - Nodemailer email verification with OTP activation.
  - Secure HTTP-only refresh tokens and short-lived JWT access tokens.
  - ImageKit API integration for avatar uploads.
- **Product Service (`product-service`)**:
  - MongoDB database operations with high-speed Redis caching.
  - Live query filtering, text regex matching, category aggregations.
- **Order Service (`order-service`)**:
  - **Multi-Vendor Order Splitting**: Single customer checkout decomposed by `shopId` into independent vendor sub-orders.
  - **Atomic Prisma Transactions (`prisma.$transaction`)**: All-or-nothing execution ensuring inventory deduction, sales tallying, and order creation succeed together.
  - **Order Cancellation & Stock Rollback**: Auto-replenishment of stock when an order is cancelled.
  - **Transactional Email Alerts**: Non-blocking Nodemailer HTML invoices on checkout, seller order alerts, live status update emails (`Processing` / `Shipped` / `Delivered`), and cancellation confirmations (`packages/utils/email`).
  - **Stripe Webhook Handler**: Secure signature validation for `payment_intent.succeeded`.
- **Kafka Service (`kafka-service`)**:
  - Background event stream consumer processing `users-event` topics.
  - Aggregates page views, country geolocation, and device metadata.

---

## 📊 Project Completion Status

| Milestone / Component | Status | Details |
| :--- | :---: | :--- |
| **API Gateway & Proxy Routing** | ✅ Complete | Reverse proxy on Port 8080, rate limiter, CORS, cookie forwarding |
| **Customer & Seller Authentication** | ✅ Complete | Email OTP verification, JWT access/refresh tokens, password recovery |
| **Profile & Avatar Management** | ✅ Complete | ImageKit CDN avatar upload, address book CRUD with default flags |
| **Catalog, Products & Offers** | ✅ Complete | Product CRUD, categories, flash deals with live countdown timers |
| **Param-Driven Live Search** | ✅ Complete | Debounced search with URL synchronization and category filters |
| **Product Quick View Modal** | ✅ Complete | React Portal (`createPortal`) on `document.body`, full mobile/desktop view |
| **Cart & Wishlist with Redis Sync** | ✅ Complete | Zustand store, Redis sync, auth login modal gate on Add to Cart |
| **Dual Checkout (COD & Stripe)** | ✅ Complete | Cash on Delivery + Stripe PaymentIntent card checkout |
| **Multi-Vendor Order Splitting** | ✅ Complete | Single checkout split into vendor sub-orders with atomic transactions |
| **Order Tracking Stepper** | ✅ Complete | Live progress: Pending ➔ Processing ➔ Shipped ➔ Delivered |
| **Customer Reviews & Ratings Engine** | ✅ Complete | Verified Buyer check (Delivered/Completed order), 5★ modal, shop & product rating auto-update |
| **Responsive Design & Mobile UI** | ✅ Complete | 4-col laptop grid, mobile drawer, snap carousel, transparent scrollbars |
| **Event Analytics via Kafka** | ✅ Complete | Visitor tracking, shop analytics, and device logging |
| **Real-Time Customer-Seller Chat** | ✅ Complete | Socket.io pipeline, draft-first Buyer Inbox (`/inbox`), synced Profile Inbox tab, Merchant Inbox (`/dashboard/inbox`), typing indicators |
| **Transactional Email Notifications** | ✅ Complete | Nodemailer HTML order confirmation invoices, merchant order alerts, status updates & cancellation emails |
| **In-App Notification Center** | ✅ Complete | Prisma `notifications` model, Redis Pub/Sub ➔ Socket.io push alerts, live Bell dropdowns in `user-ui` & `seller-ui` |
| **Seller Payouts & Automated Transfers** | 🚧 Partial | Payments ledger (`90/10` split, escrow vs. available balance) & Stripe Express onboarding link live; automated payout withdrawals remain planned |
| **Super Admin Platform Dashboard** | ⏳ Planned | Platform governance, seller verification, and commission reports |

---

## 🚀 Getting Started & Developer Setup

### Prerequisites
- **Node.js**: v20+ or v22+
- **MongoDB Atlas**: Connection URI with replica set (required for Prisma transactions)
- **Redis Server**: Local running instance (`redis://127.0.0.1:6379`) or Redis Cloud
- **Apache Kafka**: Running Kafka broker for analytics events
- **Stripe Account**: Secret key (`sk_test_...`) and Webhook secret (`whsec_...`)
- **ImageKit Account**: Public key, private key, and URL endpoint for media uploads

### 1. Installation
Clone the repository and install all dependencies:
```bash
git clone https://github.com/hashimgujjar447/HashCart.git
cd MultiVendorEcommerce
npm install
```

### 2. Environment Configuration

Configure your root `.env` (shared across backend microservices) and frontend `.env` files:

#### **Root `.env`** (Database, Redis, JWT, SMTP, Stripe, ImageKit, Kafka):
```env
DATABASE_URL="mongodb+srv://<user>:<password>@cluster0.mongodb.net/multivendor"
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_USERNAME=
REDIS_PASSWORD=

ACCESS_TOKEN_SECRET="your_access_token_secret"
REFRESH_TOKEN_SECRET="your_refresh_token_secret"

SMTP_HOST="smtp.gmail.com"
SMTP_PORT=465
SMTP_SERVICE="gmail"
SMTP_USER="your_email@gmail.com"
SMTP_PASS="your_16_char_gmail_app_password"

STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

IMAGEKIT_PUBLIC_KEY="public_..."
IMAGEKIT_PRIVATE_KEY="private_..."
IMAGEKIT_URL_ENDPOINT="https://ik.imagekit.io/..."

KAFKA_API_KEY="your_kafka_key"
KAFKA_API_SECRET="your_kafka_secret"

FRONTEND_URL=http://localhost:3000
SELLER_FRONTEND_URL=http://localhost:3001
```

#### **`apps/user-ui/.env`**:
```env
NEXT_PUBLIC_SERVER_URL=http://localhost:8080
NEXT_PUBLIC_SOCKET_URL=http://localhost:6001
```

#### **`apps/seller-ui/.env`**:
```env
NEXT_PUBLIC_SERVER_URL=http://localhost:8080
NEXT_PUBLIC_SOCKET_URL=http://localhost:6001
```

---

### 3. Generate Prisma Database Client
```bash
npx prisma generate
```

---

### 4. Running the Development Servers

Start all microservices and frontends simultaneously with Nx:
```bash
# Start all microservices and frontend applications
npm run dev

# Or launch individual applications independently:
npx nx serve api-gateway
npx nx serve auth-service
npx nx serve product-service
npx nx serve order-service
npx nx serve kafka-service
npx nx serve user-ui
npx nx serve seller-ui
```

---

## 🧪 Testing the Core Flows

1. **Customer Marketplace Experience**:
   - Navigate to `http://localhost:3000`.
   - Hover over any product card and click the **Eye icon (`👁️`)** to open the **Quick View modal** (rendered via React Portal).
   - Test live search in the header input to verify query synchronization in the URL (`/products?search=watch`).
2. **Checkout Flow**:
   - Add items to the cart and navigate to `/cart`.
   - Apply coupon code `DISCOUNT10` to receive a 10% instant discount.
   - Select or add a shipping address.
   - Choose **Cash on Delivery (COD)** or **Pay Online (Stripe)** to complete your order.
3. **Live Order Tracking**:
   - Navigate to `http://localhost:3000/profile?tab=orders`.
   - Observe the live order tracking stepper (`Order Placed` ➔ `Processing` ➔ `Shipped` ➔ `Delivered`).
4. **Merchant Order Fulfillment**:
   - Log into the Seller Portal at `http://localhost:3001`.
   - Review incoming orders under `/dashboard/orders` and manage fulfillment stages.

---

## 🔮 Future Roadmap

```
├── 1. Automated Seller Payout Transfers ➔ Stripe Connect withdrawal requests & payout ledger
├── 2. Unread Chat Header Badges         ➔ Live unread message count indicators in navigation headers
└── 3. Super Admin Governance Portal     ➔ Global analytics, seller approvals, and platform commission rates
```

---

## 📄 License

This project is licensed under the MIT License — see the LICENSE file for details.
