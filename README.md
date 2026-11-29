# 🛒 HashCart — Enterprise Multi-Vendor E-Commerce Platform

HashCart is a high-performance, distributed, multi-vendor e-commerce platform architected as a modular **Nx 23 Monorepo**. It combines decoupled **Node.js / Express 5** microservices, server-rendered **Next.js 16 (App Router)** + **React 19** frontends styled with **Tailwind CSS v4**, distributed caching & Pub/Sub via **Redis**, real-time bidirectional events with **Socket.io**, asynchronous analytics streaming over **Apache Kafka**, document persistence on **MongoDB Atlas** through **Prisma 6 ORM**, media management on **ImageKit CDN**, transactional HTML emails with **Nodemailer**, and **Stripe** payment processing.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Clients["Frontend Applications"]
        UserUI["Customer Storefront (user-ui)<br/>Port: 3000<br/>Next.js 16 • Tailwind v4 • Zustand • React Query"]
        SellerUI["Merchant Portal (seller-ui)<br/>Port: 3001<br/>Next.js 16 • Recharts • TipTap • React Query"]
    end

    subgraph Gateway["API Gateway Layer"]
        APIGateway["Reverse Proxy (api-gateway)<br/>Port: 8080<br/>Rate Limiting • CORS • Cookie Forwarding • Health Checks"]
    end

    subgraph Microservices["Backend Microservices Layer"]
        AuthService["Auth, Chat & Notifications (auth-service)<br/>Port: 6001<br/>JWT Auth • OTP • Socket.io • Chat • Notifications • Addresses"]
        ProductService["Catalog & Products (product-service)<br/>Port: 6002<br/>Product CRUD • Search & Filters • Categories • Offers • Coupons"]
        OrderService["Checkout & Orders (order-service)<br/>Port: 6004<br/>Redis Sessions • Stripe • Order Splitting • Nodemailer Emails"]
        KafkaService["Analytics Worker (kafka-service)<br/>Consumer Daemon • User, Product & Shop Insights"]
    end

    subgraph StorageInfra["Data & Cloud Infrastructure"]
        MongoDB[("MongoDB Atlas<br/>Prisma 6 ORM")]
        RedisDB[("Redis Cache & Pub/Sub<br/>Cart, Sessions, Cache & Notifications")]
        KafkaCluster["Apache Kafka<br/>Event Bus (users-event)"]
        StripeAPI["Stripe API<br/>PaymentIntents, Webhooks & Connect"]
        ImageKitCDN["ImageKit CDN<br/>Avatars & Product Media"]
        SMTPMailer["SMTP / Nodemailer<br/>OTP, Invoices & Fulfillment Emails"]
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
MultiVendorEcommerce/
├── apps/
│   ├── api-gateway/           # Port 8080 - Central reverse proxy, rate-limiting & CORS
│   ├── auth-service/          # Port 6001 - Auth, OTP, Socket.io Chat, Notifications, Shops & Addresses
│   ├── product-service/       # Port 6002 - Product CRUD, Search, Categories, Flash Offers & Coupons
│   ├── order-service/         # Port 6004 - Redis Checkout Sessions, COD & Stripe, Order Emails & Ledger
│   ├── kafka-service/         # Kafka consumer aggregating real-time user, product & shop analytics
│   ├── user-ui/               # Port 3000 - Customer storefront, live search, chat, notifications & profile
│   └── seller-ui/             # Port 3001 - Merchant portal, products, fulfillment, inbox, payouts & analytics
├── packages/
│   ├── components/            # Shared UI primitives
│   ├── error-handler/         # Centralized Express error classes & middleware
│   ├── libs/                  # Shared Prisma client & ImageKit helpers
│   ├── middleware/            # Express JWT & role authorization middlewares
│   ├── redis/                 # Shared Redis client, cache helpers & Pub/Sub singleton
│   ├── rich-text-editor/      # TipTap WYSIWYG editor for rich HTML descriptions
│   └── utils/                 # Nodemailer HTML templates (email/), Notification Pub/Sub (notifications/), Kafka, Logs
├── prisma/
│   ├── schema.prisma          # Unified MongoDB schema (Users, Sellers, Shops, Products, Orders, Reviews, Chat, Notifications, Analytics)
│   └── seed.cjs               # Idempotent marketplace seeder (categories, 10 shops, 81 products, flash deals, analytics)
└── package.json               # Root Nx scripts & dependencies
```

---

## ⚡ Ports & Network Routing Matrix

| Service | Port | Gateway Prefix | Core Responsibility |
| :--- | :---: | :--- | :--- |
| **API Gateway** | `8080` | `http://localhost:8080` | Reverse proxy routing, rate-limiting, CORS (`localhost:3000`–`3002`), cookie forwarding |
| **Auth Service** | `6001` | `/auth`, `/shop`, `/chat`, `/notifications` | Accounts, OTP, addresses, ImageKit avatars, Socket.io server, Chat & Notifications |
| **Product Service** | `6002` | `/product` | Product catalog CRUD, live search, categories, flash offers, discount coupons |
| **Order Service** | `6004` | `/order` | Checkout sessions, Stripe PaymentIntents, multi-vendor order splitting, seller ledger, transactional emails |
| **Kafka Service** | *Daemon* | *Internal* | Consumes `users-event` topic, updates visitor, product & shop analytics |
| **User UI** | `3000` | `http://localhost:3000` | Customer storefront, search, cart, checkout, order tracking, live chat, bell alerts & profile |
| **Seller UI** | `3001` | `http://localhost:3001` | Merchant dashboard, products, order fulfillment, live inbox, bell alerts, payouts ledger & analytics |

---

## ✨ Features & Implementation Details

### 1. 🛍️ Customer Storefront (`user-ui`)
- **Responsive Multi-Device UI**:
  - 4-column desktop/laptop grids and 1-column mobile cards across product & shop listings.
  - Dynamic **Hero Carousel**, **Flash Deals & Discounts** section with live countdowns, **Featured Verified Shops** snap carousel, and mobile navigation drawer (`MobileNavDrawer`).
- **Product Quick View Modal & Details Page (`/product/[slug]`)**:
  - Eye button opens a **React Portal (`createPortal`)** modal mounted on `document.body` with image gallery switcher, size/color selectors, quantity stepper, wishlist toggle, and direct store chat shortcut.
  - Dedicated Product Details view renders HTML descriptions, flexible specification tables (supporting both structured `[{ name, value }]` specs and key/value maps), verified purchase reviews, and related recommendations.
- **Synced Department Menus & Filtering (`/products`, `/offers`, `/shops`)**:
  - Header **All Departments** dropdown (`header-bottom.tsx`), mobile drawer (`mobile-nav-drawer.tsx`), and filter sidebars sync dynamically with `/product/get-categories` across all 9 seeded marketplace categories (`Electronics`, `Fashion`, `Home & Kitchen`, `Beauty & Personal Care`, `Sports & Outdoors`, `Books`, `Toys & Games`, `Health & Wellness`, `Grocery & Gourmet`).
  - Supports multi-category, price range, size (`XS`–`3XL`), named color swatches, keyword search, and sort filters (`latest`, `price-low-to-high`, `price-high-to-low`, `top-sales`).
- **Cart, Wishlist & Dual Checkout**:
  - Zustand store synchronized with backend Redis sessions and protected by a `LoginRequiredModal` auth gate.
  - Supports promo code discounts (e.g. `VOLT15`, `GLOW20`, `SUMMER20`), address book selection/creation, **Cash on Delivery (COD)**, and **Stripe Online Card** payments.
- **Customer Profile (`/profile`)**:
  - Clean 5-tab workspace (`profile`, `orders`, `inbox`, `address`, `password`) with ImageKit avatar upload, interactive responsive **Order Tracking Stepper** (`Pending` ➔ `Processing` ➔ `Shipped` ➔ `Delivered` / `Cancelled`), downloadable receipt modal, synced **Inbox** conversations list, and shipping address CRUD.

---

### 2. 🌟 Verified Buyer Reviews & Rating Engine
HashCart enforces strict anti-fake review protection:
- **Delivered-Order Eligibility Check**: Customers can only review a product or shop if they hold an authenticated order for it with status **`Delivered`** or **`Completed`** (otherwise rejected with HTTP `403 Forbidden`).
- **Dual Entry Points**: Eligible customers can launch `WriteReviewModal` from `/profile?tab=orders` or directly on `/product/[slug]`.
- **Upsert & Automatic Score Recalculation**: Updating a past review edits the existing `shopReviews` document and automatically recalculates `shops.ratings` and `products.ratings` in MongoDB.

| Review Endpoint | Method | Auth Required | Purpose |
| :--- | :---: | :---: | :--- |
| `/auth/check-review-eligibility` | `GET` | Yes (User JWT) | Checks delivered orders; returns eligibility status, order reference & existing review |
| `/auth/add-review` | `POST` | Yes (User JWT) | Verifies purchase delivery, upserts `shopReviews`, and updates shop/product average ratings |

---

### 3. 💬 Real-Time Customer-Seller Chat & Live Badges
End-to-end Socket.io messaging connecting buyers and store owners:
- **Prisma Models (`conversations` & `messages`)**: Enforces one persistent thread per customer-store pair (`@@unique([userId, shopId])`) with dual unread counters (`unreadByUser`, `unreadBySeller`) and read receipts (`seen`).
- **Socket.io Real-Time Pipeline (`auth-service`)**: Rooms `user_{userId}`, `shop_{shopId}`, and `conv_{conversationId}` deliver live messages, typing indicators (`user_typing` / `user_stop_typing`), read receipts (`Check` ➔ `CheckCheck`), and real-time `chat_unread_count_updated` badge broadcasts via `broadcastUnreadCountChanged`.
- **Live Unread Chat Badges**:
  - `user-ui`: [useUnreadChatCount.ts](apps/user-ui/src/hooks/useUnreadChatCount.ts) powers live unread badges in [Header.tsx](apps/user-ui/src/shared/widgets/Header.tsx), sticky [header-bottom.tsx](apps/user-ui/src/shared/widgets/header/header-bottom.tsx), and [mobile-nav-drawer.tsx](apps/user-ui/src/shared/widgets/header/mobile-nav-drawer.tsx), with React Query invalidation upon mark-seen.
  - `seller-ui`: [useSellerUnreadChatCount.ts](apps/seller-ui/src/app/hooks/useSellerUnreadChatCount.ts) drives badge pills on the sidebar `Inbox` item ([SidebarBarWrapper.tsx](apps/seller-ui/src/app/shared/components/sidebar/SidebarBarWrapper.tsx)) and top utility shortcut ([seller-inbox-shortcut.tsx](apps/seller-ui/src/app/shared/components/notifications/seller-inbox-shortcut.tsx)).
- **Draft-First UX**: Clicking **Chat with Seller** (`/inbox?shopId=...`) opens a ready-to-send draft thread without creating empty database records until the first message is sent.

| Chat Endpoint (User / Seller) | Method | Auth Required | Purpose |
| :--- | :---: | :---: | :--- |
| `/chat/get-or-create` | `POST` | Yes (JWT) | Finds or creates a unique user-shop conversation |
| `/chat/user-conversations` / `/chat/seller-conversations` | `GET` | Yes (User / Seller) | Fetches active conversations for customer or merchant shop |
| `/chat/messages/:conversationId` (`/seller/messages/:id`) | `GET` | Yes (User / Seller) | Retrieves chronological message history |
| `/chat/send-message` (`/seller/send-message`) | `POST` | Yes (User / Seller) | Persists message, increments unread counter & emits Socket events |
| `/chat/mark-seen/:conversationId` (`/seller/mark-seen/:id`) | `PUT` | Yes (User / Seller) | Resets unread count, marks messages seen & broadcasts updated badge count |
| `/chat/unread-count` (`/seller/unread-count`) | `GET` | Yes (User / Seller) | Returns total unread chat count for header/sidebar badges |

---

### 4. 🔔 In-App Notification Center & Transactional Emails
- **In-App Real-Time Notifications**:
  - `notifications` collection (`recipientType`, `recipientId`, `title`, `message`, `type`, `redirectLink`, `isRead`, `metadata`).
  - Microservices publish notification payloads over Redis channel `hashcart:notifications` (`packages/utils/notifications`), which `auth-service` (`socket.ts`) relays live to connected clients (`new_notification`).
  - Live dropdown bells in [`user-ui`](apps/user-ui/src/shared/components/notifications/notification-bell.tsx) and [`seller-ui`](apps/seller-ui/src/app/shared/components/notifications/seller-notification-bell.tsx) support `All` / `Unread` filtering, mark-read, mark-all-read, delete, and deep links.
  - Triggered on order placement, order fulfillment updates (`Processing`, `Shipped`, `Delivered`, `Cancelled`), verified reviews, shop follows, and first unread chat messages.
- **Transactional HTML Emails (`packages/utils/email`)**:
  - Branded Nodemailer HTML emails for OTP signup/password reset, buyer order confirmation invoices, split merchant order alerts, fulfillment stage updates, and cancellation confirmations.

| Notification Endpoint (User / Seller) | Method | Auth Required | Purpose |
| :--- | :---: | :---: | :--- |
| `/notifications` (`/notifications/seller`) | `GET` | Yes (User / Seller) | Fetches latest notifications & unread count |
| `/notifications/mark-read/:id` (`/seller/mark-read/:id`) | `PUT` | Yes (User / Seller) | Marks a single notification as read |
| `/notifications/mark-all-read` (`/seller/mark-all-read`) | `PUT` | Yes (User / Seller) | Marks all notifications as read |
| `/notifications/:id` (`/seller/:id`) | `DELETE` | Yes (User / Seller) | Deletes a notification |

---

### 5. 🏪 Merchant Portal (`seller-ui`) & Backend Microservices
- **Shop & Catalog Management**: Onboarding, shop branding/cover upload (`/dashboard/settings`), multi-image Product CRUD (`create-product`, `edit-product/[id]`, soft-delete & 24h trash restore), TipTap rich text editor, sizes/colors, specifications, custom properties, and discount coupons (`/dashboard/discount-codes`).
- **Order Splitting & Fulfillment**: Multi-vendor checkout splits customer carts by `shopId` inside atomic `prisma.$transaction` blocks with automatic inventory decrement and cancellation stock rollback.
- **Payments & Commission Ledger (`/dashboard/payments`)**: Tracks gross sales, 10% platform commission split, escrow vs. available payout balance (`Delivered` / `Completed` orders), and Stripe Connect onboarding status.
- **Real-Time Analytics (`/dashboard`)**: Recharts revenue trend charts, device usage donut breakdown, and world visitor distribution map powered by `kafka-service` (`userAnalytics`, `productAnalytics`, `shopAnalytics`).

---

## 📊 Project Completion Status

| Milestone / Component | Status | Details |
| :--- | :---: | :--- |
| **API Gateway & Proxy Routing** | ✅ Complete | Reverse proxy on Port `8080`, rate limiter, CORS, cookie forwarding |
| **Customer & Seller Authentication** | ✅ Complete | Email OTP verification, JWT access/refresh tokens, password recovery |
| **Profile & Address Management** | ✅ Complete | ImageKit avatars, synced Profile Inbox tab, shipping address CRUD |
| **Catalog, Products & Flash Offers** | ✅ Complete | Product CRUD, 9 synced categories, multi-image galleries, flash deal countdowns |
| **Param-Driven Search & Filters** | ✅ Complete | Category, sub-category, price range, size, color, sort & keyword search |
| **Product Quick View Modal** | ✅ Complete | React Portal (`createPortal`) on `document.body`, responsive desktop/mobile |
| **Cart & Wishlist with Redis Sync** | ✅ Complete | Zustand store, Redis sync, auth modal gate, coupon codes |
| **Dual Checkout (COD & Stripe)** | ✅ Complete | Cash on Delivery + Stripe PaymentIntent card checkout & webhooks |
| **Multi-Vendor Order Splitting** | ✅ Complete | Vendor sub-order splitting with atomic Prisma transactions & stock rollback |
| **Order Tracking & Verified Reviews** | ✅ Complete | Live tracking stepper + Delivered-order guarded 5★ review modal |
| **Real-Time Chat & Header Badges** | ✅ Complete | Socket.io buyer/seller inboxes, draft-first threads, live header/sidebar/drawer unread badges |
| **Transactional Email Notifications** | ✅ Complete | Nodemailer HTML invoices, merchant order alerts, status updates & cancellations |
| **In-App Notification Center** | ✅ Complete | Prisma `notifications`, Redis Pub/Sub ➔ Socket.io push alerts, Buyer & Seller bells |
| **Marketplace Data Seeder** | ✅ Complete | `prisma/seed.cjs` (`npm run seed`) populates 9 categories, 10 shops, 81 products & analytics |
| **Event Analytics via Kafka** | ✅ Complete | Visitor geo/device tracking, product views, cart/wishlist & shop analytics |
| **Seller Payouts & Automated Transfers** | 🚧 Partial | Payments ledger (`90/10` split, escrow vs. available balance) & Stripe Connect link live; automated payouts remain planned |
| **Super Admin Governance Portal** | ⏳ Planned | Deferred for a future phase: `admin-ui` (`localhost:3002`), seller approvals, dynamic commission rates & platform governance |

---

## 🌱 Marketplace Database Seeding & Demo Seller Credentials

HashCart includes an idempotent database seeder at [prisma/seed.cjs](prisma/seed.cjs) powered by live **DummyJSON** product data and verified **Unsplash** photography. Running the seed populates `site_config` (9 categories & subcategories), **10 stores**, **81 active products** (across all 9 categories), **16 active Flash Deals**, promo discount codes, `shopAnalytics`, `productAnalytics`, and clears stale Redis `cache:*` entries.

```bash
npm run seed
```

### Demo Merchant Credentials (`http://localhost:3001/login`)

All 6 seeded showcase stores share password `Seller@123`:

| Store Name | Store Category | Email | Password | Promo Code | Seeded Products |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **VoltEdge Electronics** | Electronics & Gadgets | `voltedge@hashcart.dev` | `Seller@123` | `VOLT15` (15%) | 12 |
| **Aura Beauty Studio** | Beauty & Personal Care | `aurabeauty@hashcart.dev` | `Seller@123` | `GLOW20` (20%) | 12 |
| **UrbanNest Living** | Furniture & Home Decor | `urbannest@hashcart.dev` | `Seller@123` | `HOME10` (10%) | 11 |
| **PeakPulse Athletics** | Sports & Fitness | `peakpulse@hashcart.dev` | `Seller@123` | `FIT15` (15%) | 6 |
| **FreshHarvest Gourmet** | Grocery & Supermarkets | `freshharvest@hashcart.dev` | `Seller@123` | `FRESH10` (10%) | 6 |
| **PageCraft & Play** | Books & Toys Stationery | `pagecraft@hashcart.dev` | `Seller@123` | `READ20` (20%) | 6 |

*(Existing stores such as **Hash Fashion**, **Becodemy**, **Anytime**, and **Hashims shop** are also enriched with avatars, banners, analytics, and category-matched products without altering their existing passwords.)*

---

## 🚀 Getting Started & Developer Setup

### Prerequisites
- **Node.js**: v20+ / v22+
- **MongoDB Atlas**: Replica-set URI (required for `prisma.$transaction`)
- **Redis**: Running instance (`127.0.0.1:6379` or cloud Redis)
- **Apache Kafka**: Broker credentials for analytics events
- **Stripe Account**: Secret key (`sk_test_...`) & optional webhook secret (`whsec_...`)
- **ImageKit Account**: Public key, private key & URL endpoint

### 1. Installation
```bash
git clone https://github.com/hashimgujjar447/HashCart.git
cd HashCart
npm install
```

### 2. Environment Configuration

#### **Root `.env`** (shared by microservices & `prisma/seed.cjs`):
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
# Optional for webhooks & custom redirects:
# STRIPE_WEBHOOK_SECRET="whsec_..."
# FRONTEND_URL=http://localhost:3000
# SELLER_FRONTEND_URL=http://localhost:3001

IMAGEKIT_PUBLIC_KEY="public_..."
IMAGEKIT_PRIVATE_KEY="private_..."
IMAGEKIT_URL_ENDPOINT="https://ik.imagekit.io/..."

KAFKA_API_KEY="your_kafka_key"
KAFKA_API_SECRET="your_kafka_secret"
```

#### **`apps/user-ui/.env` & `apps/seller-ui/.env`**:
```env
NEXT_PUBLIC_SERVER_URL=http://localhost:8080
NEXT_PUBLIC_SOCKET_URL=http://localhost:6001
```

### 3. Generate Prisma Client & Seed Data
```bash
npx prisma generate
npm run seed
```

### 4. Start Services & Frontends
```bash
# Run all microservices and frontends via Nx:
npm run dev

# Or run individual apps independently:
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

1. **Browse Storefront, Departments & Flash Deals**:
   - Visit `http://localhost:3000`. Explore **Flash Deals & Discounts**, **Featured Marketplace Shops**, and filter across all 9 categories via **All Departments** or `/products`.
   - Click the **Eye icon** on any product card to test the Quick View portal modal, or visit `/product/[slug]` for full specifications, size/color selection, and customer reviews.
2. **Checkout, Promo Codes & Emails**:
   - Sign in as a buyer, add products from one or multiple shops to your cart (`/cart`), test a merchant coupon such as `VOLT15` or `GLOW20` (for eligible items), and place an order using **Cash on Delivery (COD)** or **Stripe**.
   - Check your inbox for transactional order emails, inspect the Notification Bell for real-time alerts, and track stages on `/profile?tab=orders`.
3. **Real-Time Buyer-Seller Chat & Live Unread Badges**:
   - Click **Chat with Seller** on any product or shop to open `/inbox?shopId=...`, then send a message.
   - Sign in at `http://localhost:3001/login` using one of the demo merchant accounts (e.g. `voltedge@hashcart.dev` / `Seller@123`) and watch the sidebar **Inbox** badge, top utility Mail badge, Notification Bell, and `/dashboard/inbox` update in real time.

---

## 🔮 Future Roadmap

```
├── 1. Super Admin Governance Portal     ➔ Dedicated admin-ui (port 3002), seller onboarding approvals, dynamic commission rates & dispute resolution (planned for future phase)
└── 2. Automated Seller Payout Transfers ➔ Stripe Connect automated withdrawals & transfer scheduling
```

---

## 📄 License

This project is licensed under the **MIT License** (see `package.json`).
