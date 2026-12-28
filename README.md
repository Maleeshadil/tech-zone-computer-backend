# Tech Zone — Backend API

RESTful backend server for **Tech Zone Computer Solutions**, built with **Node.js**, **Express 5**, **MongoDB (Mongoose)**, **JWT Authentication**, and **Nodemailer**.

---

## Tech Stack

- **Runtime & Framework:** Node.js (ESM), Express `^5.2.1`
- **Database:** MongoDB with Mongoose `^9.4.1`
- **Authentication & Security:** JWT (`jsonwebtoken`), HTTP-only refresh token cookies (`cookie-parser`), `bcrypt`, Google OAuth verification
- **Email Service:** Nodemailer `^8.0.7` (Order confirmations, Password resets, Automated post-delivery review requests, Newsletter welcome emails)
- **Utilities:** `dotenv`, `cors`, `slugify`, `axios`

---

## Features Overview

- **Authentication & User Accounts (`/api/auth`)**
  - Email/password registration and login, Google OAuth login, JWT access + HTTP-only refresh token rotation, forgot/reset password via email, profile updates, password change, and account deletion.
- **Product Catalog & Inventory (`/api/products`, `/api/admin/products`)**
  - Public product browsing with search, category/brand/price/availability filtering, sorting, and pagination. Admin endpoints for creating, updating, and deleting products.
- **Orders & Checkout (`/api/orders`)**
  - Server-side order creation with automatic sequential order numbers (`TZ-YYYY-XXXXXX`), delivery fee calculation, automatic & coupon discount application, customer & store confirmation emails via Nodemailer, order history (`/my-orders`), and admin order status/notification management.
- **Coupon Codes (`/api/coupons`)**
  - Admin CRUD & status toggling for percentage/fixed promo codes with minimum order, max discount cap, date validity, usage limits, per-user limits, and product/category/brand restrictions. Validates coupons at checkout and re-validates on order placement.
- **Automatic Discounts (`/api/automatic-discounts`)**
  - Rule-based automatic discounts evaluated at checkout and order creation with active date ranges, already-discounted product rules, stacking configuration, and priority/highest-discount conflict resolution.
- **Store & Product Reviews (`/api/reviews`)**
  - Collects both Store Reviews and verified-purchase Product Reviews (enforcing 1 review per customer per delivered order item via MongoDB unique indexes), server-side rating validation, customer edit/delete, and admin moderation/replies.
- **Automated Review Request Scheduler**
  - Hourly background job (`services/reviewRequestScheduler.js`) that emails customers 3–7 days after order delivery with individual product review links and an optional store review link.
- **Locations (`/api/locations`)**
  - Dependent Province, District, and City endpoints (`Province`, `District`, `City` models) for checkout shipping forms.
- **Newsletter (`/api/newsletter`)**
  - Stores email subscribers and sends a welcome confirmation email.
- **Store Settings (`/api/settings`)**
  - Centralized store configuration (General, Contact, Shipping, Payment, Orders, Notifications) exposed via public and admin endpoints.
- **Admin Dashboard, Customers & Reports (`/api/admin/customers`, `/api/orders/admin/dashboard`, `/api/orders/admin/reports`)**
  - Aggregated KPI metrics, sales/orders/customer time-series analytics, category breakdowns, and customer management.
- **Real-Time Updates via SSE (`/api/events`)**
  - Lightweight Server-Sent Events broadcaster (`utils/realtimeEvents.js`) that pushes `products:updated`, `settings:updated`, and `reviews:updated` events to connected clients in real time whenever an Admin updates products, settings, or review statuses.

---

## Project Structure

```text
backend/
├── config/          # Database connection (db.js)
├── controllers/     # Request handlers for auth, products, orders, coupons, discounts, reviews, settings, locations, newsletter
├── middlewares/     # authMiddleware, adminMiddleware, errorHandlerMiddleware
├── models/          # Mongoose schemas (User, Product, Order, Coupon, AutomaticDiscount, Review, StoreSettings, Subscriber, Province, District, City, Token, Counter)
├── routers/         # Express route definitions
├── scripts/         # Seed scripts (seedAdmin.js, seedLocations.js)
├── services/        # emailService.js & reviewRequestScheduler.js
├── templates/       # HTML email templates (orderConfirmation, resetPassword, reviewRequest)
├── utils/           # apiError, apiResponse, asyncHandler, couponHelper, automaticDiscountHelper, generateToken, sequenceHelper, realtimeEvents
├── app.js           # Express app & route mounting
└── server.js        # HTTP server & background scheduler startup
```

---

## Getting Started

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Configure Environment Variables
Create a `.env` file in `backend/`:
```env
PORT=8000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_access_token_secret
JWT_REFRESH_SECRET=your_refresh_token_secret
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your_email@gmail.com
MAIL_PASS=your_app_password
MAIL_FROM=your_email@gmail.com
SYSTEM_EMAIL=store_alert@techzone.lk
FRONTEND_URL=http://localhost:5173
```

### 3. Seed Initial Data (Optional)
```bash
npm run seed:admin
npm run seed:locations
```

### 4. Run the Server
```bash
# Development (with nodemon)
npm run dev

# Production
npm start
```
