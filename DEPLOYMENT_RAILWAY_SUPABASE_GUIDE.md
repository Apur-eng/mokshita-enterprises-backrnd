# Deployment Guide: Railway (Backend) + Supabase (Database & Image Storage)

This guide provides step-by-step instructions for deploying the **Mokshita Backend** (`mokshita-new-backend`) to **Railway**, using **Supabase** for PostgreSQL database hosting and permanent image storage.

---

## 🏗️ Architecture Overview

```
 ┌─────────────────────────┐
 │   Vercel (Frontend)     │
 │  (Mokshita Enterprises) │
 └────────────┬────────────┘
              │ REST API Calls (HTTP / JSON)
              ▼
 ┌─────────────────────────┐
 │    Railway (Backend)    │
 │  (Node.js / Express)    │
 └──────┬────────────┬─────┘
        │            │
        │ SQL        │ Supabase Storage API
        ▼            ▼
 ┌──────────────┐  ┌─────────────────────────┐
 │ Supabase DB  │  │ Supabase Storage        │
 │ (PostgreSQL) │  │ Bucket: product-images  │
 └──────────────┘  └─────────────────────────┘
```

* **Frontend (Vercel)**: Renders user interface & admin dashboard.
* **Backend (Railway)**: Executes Express routing, JWT authentication, input validation, Razorpay payments/webhooks, and API middleware.
* **Database (Supabase PostgreSQL)**: Stores users, products, categories, orders, and cart items.
* **Image Storage (Supabase Storage)**: Stores product images uploaded via the admin dashboard and serves them over a fast global CDN.

---

## 📌 Step-by-Step Deployment Instructions

### Step 1: Set Up Supabase (Database & Storage)

1. **Create a Supabase Project**:
   - Log in to [supabase.com](https://supabase.com) and click **New Project**.
   - Set a name (e.g., `mokshita-db`) and create a strong **Database Password** (save this password).
   - Select your nearest region (e.g., `South Asia (Mumbai)`).

2. **Retrieve Database Connection Strings**:
   - Navigate to **Project Settings** → **Database** → **Connection String** → **URI**.
   - Copy the **Direct Connection String** (Port `5432`):
     ```text
     postgresql://postgres.[PROJECT-REF]:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
     ```
   - Copy the **Transaction Pooler Connection String** (Port `6543`):
     ```text
     postgresql://postgres.[PROJECT-REF]:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
     ```

3. **Configure Storage Bucket for Product Images**:
   - Go to **Storage** in the left sidebar menu.
   - Click **New Bucket**. Name it: `product-images`.
   - **Crucial**: Toggle **Public Bucket** to **ON** (so image URLs can be viewed publicly by your frontend).
   - Click **Save**.

4. **Retrieve Supabase API Credentials**:
   - Go to **Project Settings** → **API**.
   - Copy **Project URL** (`SUPABASE_URL`): `https://[PROJECT-REF].supabase.co`
   - Copy **`service_role` key** (`SUPABASE_SERVICE_ROLE_KEY`): Secret key starting with `ey...` (Do NOT use the public `anon` key).

---

### Step 2: Push Database Schema & Data to Supabase

Choose **Method A** or **Method B**:

#### Method A: Import Existing SQL Dump (`mokshita_dump.sql`)
Open terminal in your project directory and run:
```bash
psql "postgresql://postgres.[PROJECT-REF]:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:5432/postgres" -f mokshita_dump.sql
```
*(Alternatively: Open Supabase Dashboard → **SQL Editor** → Paste contents of `mokshita_dump.sql` → Click **Run**).*

#### Method B: Run Migration & Seed Scripts
Set `DATABASE_URL` in your local `.env` to the Supabase Port 5432 Direct connection string, then run:
```bash
npm run db:setup
```

---

### Step 3: Deploy Backend to Railway

1. **Push Code to GitHub**:
   - Ensure your latest backend code is pushed to your GitHub repository.

2. **Create Railway Project**:
   - Log in to [railway.app](https://railway.app).
   - Click **+ New Project** → **Deploy from GitHub repo**.
   - Select your backend repository (`mokshita-new-backend`).

3. **Configure Environment Variables in Railway**:
   - Click on your deployed service in Railway → Go to **Variables** tab.
   - Add the following environment variables:

| Variable Name | Value / Format | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enables production security & connection pooling |
| `DATABASE_URL` | `postgresql://postgres.[REF]:[PASS]@...:6543/postgres` | **Use Port 6543** (Transaction Pooler) |
| `JWT_SECRET` | `your_64_char_random_secret_key` | JWT token encryption |
| `JWT_EXPIRES_IN` | `7d` | Token expiry duration |
| `ALLOWED_ORIGINS` | `https://your-frontend.vercel.app,https://yourdomain.com` | CORS whitelist for browser security |
| `SUPABASE_URL` | `https://[YOUR-PROJECT-REF].supabase.co` | Supabase Storage API endpoint |
| `SUPABASE_SERVICE_ROLE_KEY` | `ey...` | Supabase Service Role Secret Key |
| `SUPABASE_BUCKET` | `product-images` | Storage bucket name |
| `RAZORPAY_KEY_ID` | `rzp_live_xxxxxxxx` or `rzp_test_xxxxxxxx` | Razorpay Key ID |
| `RAZORPAY_KEY_SECRET` | `your_razorpay_secret` | Razorpay Key Secret |
| `RAZORPAY_WEBHOOK_SECRET`| `your_webhook_secret` | Razorpay Webhook Verification |

> **Note on `PORT`**: Do **NOT** set `PORT` manually in Railway. Railway automatically assigns `PORT` dynamically and binds it to your container.

4. **Generate Railway Public Domain**:
   - Go to **Settings** tab in Railway → Under **Networking**, click **Generate Domain**.
   - Copy your deployment URL (e.g. `https://mokshita-backend-production.up.railway.app`).

---

### Step 4: Required Code Changes

#### Are Source Code Changes Required? 
**No! Zero source code modifications are required in your backend.**

The current codebase is already built specifically for this architecture:
* `src/config/db.js`: Automatically uses `process.env.DATABASE_URL` with SSL enabled for production connection pooling.
* `src/middlewares/upload.middleware.js`: Automatically uploads image buffers directly to `process.env.SUPABASE_BUCKET` using `@supabase/supabase-js` and returns public CDN URLs.
* `src/routes/payment.routes.js`: Safely executes Razorpay order creation and webhook verification on the server.

---

### Step 5: Connect Frontend (Vercel)

1. Open your frontend code or Vercel Environment Variables configuration.
2. Update the API Base URL to point to your Railway domain:
   ```js
   const API_BASE_URL = 'https://mokshita-backend-production.up.railway.app/api';
   ```
3. Ensure your Railway `ALLOWED_ORIGINS` environment variable includes your Vercel deployment domain to avoid CORS issues.

---

### Step 6: Verification & Testing Checklist

- [ ] **Health Check**: Open `https://your-railway-url.up.railway.app/` in your browser. It should respond with server status.
- [ ] **Database Connection**: Run `node test-db.js` or inspect Railway build logs to verify successful pool connection to Supabase PostgreSQL.
- [ ] **Admin Login**: Log in via Admin Dashboard (`/api/auth/login`) to ensure JWT issuing works.
- [ ] **Product Addition & Upload**: Create a new product in Admin Dashboard with an image. Verify that the image is saved to Supabase Storage and rendered on the product page via Supabase CDN.
- [ ] **Orders & Payment**: Place a test order to verify Razorpay order creation and webhook processing.
