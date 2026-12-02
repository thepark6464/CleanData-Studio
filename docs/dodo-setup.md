# Dodo Payments Setup & Configuration Guide

This guide covers configuring **Dodo Payments** (`https://dodopayments.com/`) for **CleanData Studio** across **Test Mode** and **Live Mode**, including:

1. Creating Test Mode and Live Mode API keys (`DODO_API_KEY`).
2. Manually creating the 3 monthly subscription products and 4 one-time credit pack products in INR inside the Dodo Payments dashboard and mapping their product IDs (`DODO_PRODUCT_*`).
3. Registering the unified webhook endpoint (`https://cleandata-studio.vercel.app/api/v1/webhooks/payments`), subscribing to Dodo events, and configuring Standard Webhooks signature verification (`DODO_WEBHOOK_SECRET`).
4. Understanding return URL redirects, server-side checkout verification (`/api/v1/billing/verify`), Vercel backend environment variables, and Test-to-Live promotion.

---

## 1. Environments & API Base URLs

CleanData Studio integrates with Dodo Payments via the FastAPI backend adapter (`backend/app/services/payments.py`) using Hosted Checkout Sessions (`POST /checkouts`) and Standard Webhooks verification (`standardwebhooks`).

| Setting | Test Mode (Sandbox) | Live Mode (Production) |
|---|---|---|
| `PAYMENT_PROVIDER` | `dodo` | `dodo` |
| `DODO_ENVIRONMENT` | `test_mode` | `live_mode` |
| API Base URL (auto-selected by backend) | `https://test.dodopayments.com` | `https://live.dodopayments.com` |
| Checkout Flow | Redirect to Dodo hosted `checkout_url` | Redirect to Dodo hosted `checkout_url` |

> **Security Rule:** All Dodo Payments secrets (`DODO_API_KEY`, `DODO_WEBHOOK_SECRET`, and product mappings) are **backend-only**. Configure them exclusively on the FastAPI backend Vercel service — never expose them in `VITE_*` frontend variables.

---

## 2. Generate API Keys (Test Mode & Live Mode)

Test Mode and Live Mode maintain **separate** API keys, products, and webhook signing secrets in the Dodo Payments Dashboard (`https://app.dodopayments.com/`). Switch the dashboard mode toggle between **Test Mode** and **Live Mode** before creating keys and products for each environment.

1. Sign in to the **Dodo Payments Dashboard**.
2. Select **Test Mode** (or **Live Mode** after verification/KYC approval).
3. Navigate to **Developer → API Keys** and create a new API Key.
4. Copy the secret bearer key immediately and map it to `DODO_API_KEY` on your FastAPI backend service.

---

## 3. Manual Product & Pricing Setup in Dodo Dashboard (INR)

CleanData Studio **never auto-creates products** in Dodo Payments. You must manually create each product in your Dodo Payments dashboard (separately in Test Mode and Live Mode) with exact **INR (`₹`)** pricing, then copy the generated `pdt_...` product IDs into backend environment variables.

### Monthly Subscription Products (Recurring — Monthly Interval, INR)

| CleanData Plan | Billing Type | Billing Interval | Price (INR) | Monthly Credits | Required Backend Env Var |
|---|---|---|---:|---:|---|
| **Free** | *(No Dodo product — free tier)* | — | ₹0 | 0 | *(None)* |
| **Starter** | Subscription (Recurring) | Every 1 Month | ₹299.00 (`29900` paise) | 100 | `DODO_PRODUCT_STARTER` |
| **Pro** | Subscription (Recurring) | Every 1 Month | ₹799.00 (`79900` paise) | 500 | `DODO_PRODUCT_PRO` |
| **Business** | Subscription (Recurring) | Every 1 Month | ₹1,999.00 (`199900` paise) | 2,000 | `DODO_PRODUCT_BUSINESS` |

### One-Time Credit Pack Products (One-Time Payment, INR)

| Credit Pack | Billing Type | Price (INR) | Purchased Credits | Expiry | Required Backend Env Var |
|---|---|---:|---:|---|---|
| **10 Credits** | One-time | ₹49.00 (`4900` paise) | 10 | 12 months (365 days) | `DODO_PRODUCT_PACK_10` |
| **50 Credits** | One-time | ₹149.00 (`14900` paise) | 50 | 12 months (365 days) | `DODO_PRODUCT_PACK_50` |
| **150 Credits** | One-time | ₹349.00 (`34900` paise) | 150 | 12 months (365 days) | `DODO_PRODUCT_PACK_150` |
| **500 Credits** | One-time | ₹899.00 (`89900` paise) | 500 | 12 months (365 days) | `DODO_PRODUCT_PACK_500` |

> **Important:** Match the exact INR price (`299`, `799`, `1999`, `49`, `149`, `349`, `899`) and currency (`INR`) in the Dodo dashboard. CleanData's backend strictly validates both `product_id`, `INR` currency, and `amount_paise` against its catalog before granting credits or activating subscriptions.

---

## 4. Webhook Endpoint & Standard Webhooks Setup

CleanData Studio exposes one unified webhook receiver for both one-time credit pack events and recurring subscription lifecycle events:

* **FastAPI Route:** `POST /api/v1/webhooks/payments`
* **Vercel Multi-Service Routing:** `vercel.json` routes `/api` and `/api/(.*)` directly to the `backend` FastAPI service.

### Public Webhook URLs

| Environment | Webhook URL | Notes |
|---|---|---|
| **Production** | `https://cleandata-studio.vercel.app/api/v1/webhooks/payments` | HTTPS required, returns HTTP `200 OK`, verified via Standard Webhooks headers |
| **Preview / Staging** | `https://<your-vercel-preview-domain>/api/v1/webhooks/payments` | Point to Preview deployment with `DODO_ENVIRONMENT="test_mode"` |
| **Local Development** | `https://<your-tunnel-host>/api/v1/webhooks/payments` | Expose local port `8000` (or `3000`) via an HTTPS tunnel such as `ngrok` |

### Events to Subscribe in Dodo Dashboard

Navigate to **Developer → Webhooks → Add Endpoint**, enter your webhook URL, and enable these events:

* **Payments & Refunds:**
  * `payment.succeeded`
  * `payment.failed`
  * `refund.succeeded`
* **Subscriptions:**
  * `subscription.active`
  * `subscription.renewed`
  * `subscription.on_hold`
  * `subscription.failed`
  * `subscription.cancelled`
  * `subscription.expired`

### Signing Secret & Standard Webhooks Verification

After creating the webhook endpoint in the Dodo Payments dashboard, copy the signing secret (`whsec_...`) and set it as `DODO_WEBHOOK_SECRET` on your FastAPI backend service.

CleanData verifies every webhook against the **exact raw request body** using the `standardwebhooks` library and requires:
* `webhook-id`
* `webhook-timestamp` (enforced within ±5 minutes tolerance against replay attacks)
* `webhook-signature` (`v1,<base64_hmac_sha256>`)

Requests missing headers, carrying expired timestamps, or failing HMAC verification are rejected with HTTP `401 INVALID_WEBHOOK_SIGNATURE`.

---

## 5. Return URLs & Server-Side Verification Flow

When `POST /api/v1/billing/checkout` initializes a hosted checkout session via Dodo `POST /checkouts`, the backend sets:

```text
https://cleandata-studio.vercel.app/dashboard/billing?kind={kind}&checkout_ref={checkout_ref}
```

*(Derived dynamically from `ALLOWED_ORIGIN` / `FRONTEND_URL` / Vercel host settings, using `http://localhost:3000` locally and `https://cleandata-studio.vercel.app` in production.)*

1. The frontend validates the returned `checkout_url` (`https?://`) and redirects the browser to Dodo Payments hosted checkout (`window.location.assign(...)`).
2. After payment completion, Dodo redirects back to `/dashboard/billing` appending parameters such as `payment_id`, `subscription_id`, `session_id`, and `status`.
3. `BillingPage` parses the URL parameters (and falls back to `sessionStorage` if needed) and calls `POST /api/v1/billing/verify`.
4. The backend queries Dodo directly (`GET /checkouts/{session_id}`, `GET /payments/{payment_id}`, `GET /subscriptions/{subscription_id}`), validates ownership, `INR` currency, catalog `product_id`, and `amount_paise`, reconciles any missing rows idempotently, and activates plans/credits.
5. `POST /api/v1/billing/return` (and `GET`) also remains available as a compatibility redirector to `/dashboard/billing`.

---

## 6. Vercel Backend Environment Variables

Configure these variables on your **Vercel FastAPI backend project** (under **Settings → Environment Variables**):

```env
ENVIRONMENT="production"
ALLOWED_ORIGIN="https://cleandata-studio.vercel.app"

PAYMENT_PROVIDER="dodo"
DODO_ENVIRONMENT="test_mode"          # Switch to "live_mode" for production payments
DODO_API_KEY="<dodo_api_key>"
DODO_WEBHOOK_SECRET="whsec_<dodo_webhook_secret>"

DODO_PRODUCT_STARTER="pdt_..."
DODO_PRODUCT_PRO="pdt_..."
DODO_PRODUCT_BUSINESS="pdt_..."
DODO_PRODUCT_PACK_10="pdt_..."
DODO_PRODUCT_PACK_50="pdt_..."
DODO_PRODUCT_PACK_150="pdt_..."
DODO_PRODUCT_PACK_500="pdt_..."
```

> **Note:** Keep Test Mode keys/product IDs on Vercel **Preview** (`DODO_ENVIRONMENT="test_mode"`) and Live Mode keys/product IDs on Vercel **Production** (`DODO_ENVIRONMENT="live_mode"`).

---

## 7. Test-to-Live Promotion Checklist

- [ ] Supabase migrations `0001` through `0008_dodo_payments.sql` applied to the production database.
- [ ] All 7 INR products created in **Dodo Live Mode** and mapped to `DODO_PRODUCT_*` in Vercel Production env vars.
- [ ] Live Mode `DODO_API_KEY` set and `DODO_ENVIRONMENT="live_mode"` configured on Vercel Production backend.
- [ ] Webhook endpoint `https://cleandata-studio.vercel.app/api/v1/webhooks/payments` registered in **Dodo Live Mode** for all 9 `payment.*`, `refund.*`, and `subscription.*` events, with its `whsec_...` secret stored in `DODO_WEBHOOK_SECRET`.
- [ ] Fresh backend and frontend deployments triggered after updating env vars.
- [ ] Verified one end-to-end credit pack purchase (`10 Credits`) and one subscription activation + cancellation cycle (`Starter` or `Pro`) with webhook idempotency confirmed.
