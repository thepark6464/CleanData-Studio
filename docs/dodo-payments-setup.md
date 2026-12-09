# Dodo Payments Setup & Configuration Guide (Test Mode & Live Mode)

This guide covers configuring **Dodo Payments** (`https://dodopayments.com/`) for **CleanData Studio** across **Test Mode** and **Live Mode** using the official `dodopayments` Python SDK, Standard Webhooks verification, Supabase PostgreSQL persistence, and Vercel multi-service deployment.

---

## 1. Environments, SDK & Fail-Closed Guardrails

CleanData Studio integrates with Dodo Payments on the FastAPI backend (`backend/app/services/payments.py`) via `AsyncDodoPayments` (`dodopayments`) using Hosted Checkout Sessions (`client.checkout_sessions.create`) and raw-body Standard Webhooks verification.

| Setting | Test Mode (Preview / Local Dev) | Live Mode (Production) |
|---|---|---|
| `DODO_PAYMENTS_ENVIRONMENT` | `test_mode` | `live_mode` |
| Dodo API Base URL (selected by SDK) | `https://test.dodopayments.com` | `https://live.dodopayments.com` |
| Checkout Flow | Redirect to Dodo hosted `checkout_url` | Redirect to Dodo hosted `checkout_url` |

> **Canonical & Backward-Compatible Environment Names**
> * `DODO_PAYMENTS_API_KEY` (alias: `DODO_API_KEY`)
> * `DODO_PAYMENTS_ENVIRONMENT` (alias: `DODO_ENVIRONMENT`)
> * `DODO_PAYMENTS_WEBHOOK_KEY` (alias: `DODO_WEBHOOK_SECRET`)
> * `DODO_PRODUCT_CREDITS_10`, `DODO_PRODUCT_CREDITS_50`, `DODO_PRODUCT_CREDITS_150`, `DODO_PRODUCT_CREDITS_500` (aliases: `DODO_PRODUCT_PACK_10`, `DODO_PRODUCT_PACK_50`, `DODO_PRODUCT_PACK_150`, `DODO_PRODUCT_PACK_500`)

### Built-in Fail-Closed Environment Safety
1. **Explicit Environment Required in Cloud/Production**: `DODO_PAYMENTS_ENVIRONMENT` must be explicitly `test_mode` or `live_mode`. Invalid or conflicting environment values fail closed with HTTP `503`.
2. **Vercel Preview Guard**: When `VERCEL_ENV="preview"`, the backend rejects `live_mode` and requires `test_mode`.
3. **Vercel Production Guard**: When `VERCEL_ENV="production"`, the backend rejects `test_mode` and requires `live_mode`.
4. **Test-ID-in-Live Guard**: Known Test Mode `pdt_...` product IDs are rejected automatically if `DODO_PAYMENTS_ENVIRONMENT="live_mode"`.
5. **Pre-Checkout Catalog Validation**: Before creating a checkout session, the backend retrieves the target product via Dodo's API (`client.products.retrieve`) and verifies that `INR` currency, catalog price (paise), and recurring vs. one-time product type match CleanData Studio's catalog.
6. **Backend-Only Secrets**: Never place `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, or internal server secrets in `VITE_*` frontend variables.

---

## 2. Generate API Keys (Test Mode & Live Mode)

Test Mode and Live Mode maintain **separate** API keys, products, and webhook signing secrets inside the Dodo Payments Dashboard (`https://app.dodopayments.com/`).

1. Sign in to the **Dodo Payments Dashboard**.
2. Toggle between **Test Mode** and **Live Mode** (after business/KYC verification) before generating credentials.
3. Navigate to **Developer → API Keys** and create an API key.
4. Set that secret as `DODO_PAYMENTS_API_KEY` on your FastAPI backend service (`Preview` = Test Mode key, `Production` = Live Mode key).

---

## 3. Manual Product & Pricing Setup in Dodo Dashboard (INR)

CleanData Studio **never auto-creates products** in Dodo Payments. Products must exist separately in Test Mode and Live Mode with exact **INR (`₹`)** pricing.

### Monthly Subscription Products (Recurring — Every 1 Month, INR)

| CleanData Plan | Billing Interval | Price (INR) | Monthly Credits | Backend Env Var | Verified Test Mode Product ID *(Test Only)* |
|---|---|---:|---:|---|---|
| **Free** | *(Free tier — no Dodo product)* | ₹0 | 0 | *(None)* | — |
| **Starter** | Every 1 Month | ₹299.00 (`29900` paise) | 100 | `DODO_PRODUCT_STARTER` | `pdt_0NtPDHi6qgmvg1c5xftc2` |
| **Pro** | Every 1 Month | ₹799.00 (`79900` paise) | 500 | `DODO_PRODUCT_PRO` | `pdt_0NtPDHjfXxLyepOR4aXRK` |
| **Business** | Every 1 Month | ₹1,999.00 (`199900` paise) | 2,000 | `DODO_PRODUCT_BUSINESS` | `pdt_0NtPDHkiXoBaaYFPivVaH` |

### One-Time Credit Pack Products (One-Time Payment, INR, 365-Day Expiry)

| Credit Pack | Billing Type | Price (INR) | Credits | Backend Env Var | Verified Test Mode Product ID *(Test Only)* |
|---|---|---:|---:|---|---|
| **10 Credits** | One-time | ₹49.00 (`4900` paise) | 10 | `DODO_PRODUCT_CREDITS_10` | `pdt_0NtPDHlpH3Ns1iPubjar1` |
| **50 Credits** | One-time | ₹149.00 (`14900` paise) | 50 | `DODO_PRODUCT_CREDITS_50` | `pdt_0NtPDHmkifiTQaYY2iXyn` |
| **150 Credits** | One-time | ₹349.00 (`34900` paise) | 150 | `DODO_PRODUCT_CREDITS_150` | `pdt_0NtPDHnecc8H0fvyDERCj` |
| **500 Credits** | One-time | ₹899.00 (`89900` paise) | 500 | `DODO_PRODUCT_CREDITS_500` | `pdt_0NtPDHoZzpajAXMPB9OdL` |

> **Important:** The `pdt_0Nt...` IDs above belong exclusively to **Test Mode**. For Live Mode, manually create the 7 matching INR products in the **Dodo Live Mode Dashboard** and assign their live `pdt_...` IDs strictly via Vercel Production Environment Variables—never hardcode live product IDs in source code.

---

## 4. Webhook Endpoint & Standard Webhooks Setup

CleanData Studio exposes one unified webhook receiver for payments, refunds, and recurring subscription lifecycle events:

* **FastAPI Route:** `POST /api/v1/webhooks/payments`
* **Vercel Multi-Service Routing:** `vercel.json` routes `/api` and `/api/(.*)` directly to the `backend` FastAPI service.

### Public Webhook URLs

| Environment | Webhook URL | Notes |
|---|---|---|
| **Production (Live Mode)** | `https://cleandata-studio.vercel.app/api/v1/webhooks/payments` | Register in Dodo **Live Mode** (`DODO_PAYMENTS_ENVIRONMENT="live_mode"`) |
| **Preview / Staging (Test Mode)** | `https://<your-vercel-preview-domain>/api/v1/webhooks/payments` | Register in Dodo **Test Mode** (`DODO_PAYMENTS_ENVIRONMENT="test_mode"`) |
| **Local Development (Test Mode)** | `https://<your-tunnel-host>/api/v1/webhooks/payments` | Expose local backend via an HTTPS tunnel such as `ngrok` |

### Events to Subscribe in Dodo Dashboard

Navigate to **Developer → Webhooks → Add Endpoint**, enter your webhook URL, and subscribe to all **13 events**:

* **One-Time Payments & Refunds:**
  * `payment.succeeded`
  * `payment.failed`
  * `payment.processing`
  * `payment.cancelled`
  * `refund.succeeded`
* **Subscriptions Lifecycle:**
  * `subscription.active`
  * `subscription.updated` *(syncs `cancel_at_next_billing_date` / `cancel_at_period_end`)*
  * `subscription.renewed`
  * `subscription.plan_changed` *(upgrades/downgrades plan & syncs entitlement)*
  * `subscription.on_hold`
  * `subscription.failed`
  * `subscription.cancelled`
  * `subscription.expired`

### Signing Secret & Standard Webhooks Verification

After creating each webhook endpoint in Dodo Payments, copy its signing secret (`whsec_...`) into `DODO_PAYMENTS_WEBHOOK_KEY` on your FastAPI backend service.

Every `POST /api/v1/webhooks/payments` request is verified against the **exact raw request body** before JSON parsing using the `standardwebhooks` library (`webhook-id`, `webhook-timestamp` within ±5 minutes tolerance, and `webhook-signature`). Invalid or stale signatures return HTTP `401 INVALID_WEBHOOK_SIGNATURE`.

---

## 5. Return URLs & Server-Side Verification Flow

1. `POST /api/v1/billing/checkout` creates a Dodo hosted checkout session with:
   `return_url = https://cleandata-studio.vercel.app/dashboard/billing?kind={kind}&checkout_ref={checkout_ref}`
   *(using the active Preview or localhost origin outside Production)*.
2. After checkout, Dodo redirects to `/dashboard/billing` appending query parameters such as `payment_id`, `subscription_id`, `session_id`, and `status`.
3. `BillingPage` calls `POST /api/v1/billing/verify` (authenticated via Supabase JWT).
4. **Credits and plans are never granted from query parameters or redirects.** The backend verifies checkout session, payment, and subscription status directly with Dodo's API (`client.checkout_sessions.retrieve`, `client.payments.retrieve`, `client.subscriptions.retrieve`), checks user ownership, `INR` currency, product ID, and amount, and persists changes atomically in Supabase PostgreSQL.

---

## 6. Vercel Backend Environment Variables

Configure these variables on the **Vercel FastAPI backend project** (**Settings → Environment Variables**):

### Vercel Preview (`DODO_PAYMENTS_ENVIRONMENT="test_mode"`)
```env
ENVIRONMENT="production"
PAYMENT_PROVIDER="dodo"
DODO_PAYMENTS_ENVIRONMENT="test_mode"
DODO_PAYMENTS_API_KEY="<dodo_test_mode_api_key>"
DODO_PAYMENTS_WEBHOOK_KEY="whsec_<dodo_test_mode_webhook_key>"

DODO_PRODUCT_STARTER="pdt_0NtPDHi6qgmvg1c5xftc2"
DODO_PRODUCT_PRO="pdt_0NtPDHjfXxLyepOR4aXRK"
DODO_PRODUCT_BUSINESS="pdt_0NtPDHkiXoBaaYFPivVaH"
DODO_PRODUCT_CREDITS_10="pdt_0NtPDHlpH3Ns1iPubjar1"
DODO_PRODUCT_CREDITS_50="pdt_0NtPDHmkifiTQaYY2iXyn"
DODO_PRODUCT_CREDITS_150="pdt_0NtPDHnecc8H0fvyDERCj"
DODO_PRODUCT_CREDITS_500="pdt_0NtPDHoZzpajAXMPB9OdL"
```

### Vercel Production (`DODO_PAYMENTS_ENVIRONMENT="live_mode"`)
```env
ENVIRONMENT="production"
ALLOWED_ORIGIN="https://cleandata-studio.vercel.app"
PAYMENT_PROVIDER="dodo"
DODO_PAYMENTS_ENVIRONMENT="live_mode"
DODO_PAYMENTS_API_KEY="<dodo_live_mode_api_key>"
DODO_PAYMENTS_WEBHOOK_KEY="whsec_<dodo_live_mode_webhook_key>"

DODO_PRODUCT_STARTER="<live_mode_starter_pdt_id>"
DODO_PRODUCT_PRO="<live_mode_pro_pdt_id>"
DODO_PRODUCT_BUSINESS="<live_mode_business_pdt_id>"
DODO_PRODUCT_CREDITS_10="<live_mode_credits_10_pdt_id>"
DODO_PRODUCT_CREDITS_50="<live_mode_credits_50_pdt_id>"
DODO_PRODUCT_CREDITS_150="<live_mode_credits_150_pdt_id>"
DODO_PRODUCT_CREDITS_500="<live_mode_credits_500_pdt_id>"
```

---

## 7. Test-to-Live Promotion Checklist

- [ ] Apply Supabase SQL migrations `0001` through `0009_dodo_payments_hardening.sql` to the target database.
- [ ] Run an end-to-end **Test Mode** verification on Vercel Preview (`10 Credits` purchase, `Starter` subscription activation, plan change/cancellation, and webhook replay idempotency).
- [ ] Create all 7 INR products (3 monthly recurring, 4 one-time) in **Dodo Live Mode**.
- [ ] Set `DODO_PAYMENTS_ENVIRONMENT="live_mode"`, Live Mode `DODO_PAYMENTS_API_KEY`, and all 7 Live Mode `DODO_PRODUCT_*` IDs on the **Vercel Production** backend service.
- [ ] Register `https://cleandata-studio.vercel.app/api/v1/webhooks/payments` in **Dodo Live Mode Webhooks** for all 13 events listed above and set its `whsec_...` key in `DODO_PAYMENTS_WEBHOOK_KEY` (Production).
- [ ] Trigger fresh Production backend & frontend Vercel deployments after saving env vars.
- [ ] Verify one small real Live Mode transaction (`10 Credits`) and inspect Dodo webhook delivery (`200 OK`) + Supabase `payments`, `credit_wallets`, and `credit_ledger`.
