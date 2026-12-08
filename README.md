# CleanData Studio

**A modern, privacy-focused data cleaning platform built for accuracy, reliability, and simplicity.**

CleanData Studio is a SaaS data-cleaning application designed to help individuals, developers, and businesses clean, standardize, validate, and transform messy datasets.

It combines a modern React interface with a deterministic Python-powered backend, allowing users to process structured data through configurable cleaning operations.

🌐 **Live Application:** https://cleandata-studio.vercel.app/

---

## ✨ Features

### Data Cleaning Engine
- Remove duplicate records.
- Remove empty rows.
- Trim unnecessary whitespace.
- Normalize text values.
- Standardize date formats.
- Normalize email addresses.
- Normalize phone numbers.
- Handle missing values.
- Validate email, phone, date, and numeric fields.
- Detect placeholder values such as `N/A`, `NULL`, `UNKNOWN`, and `-`.
- Rename columns.
- Generate data quality scores.

### Data Review & Export
- Review cleaning operations.
- Preview cleaned datasets.
- Compare original and cleaned data.
- Export cleaned CSV files.
- XLSX export for supported plans.
- Formula-injection protection during exports.

### SaaS Platform
- User authentication.
- Subscription-based pricing.
- Credit-based processing.
- Usage tracking.
- User dashboard.
- API access for eligible plans.
- Billing and subscription management.
- Secure file processing.

### Privacy & Security
- Deterministic cleaning without AI/ML dependencies.
- Browser-based cleaning for supported operations.
- Server-side processing for larger datasets.
- Input file retention limited to the configured retention period.
- Secure authentication using Supabase.
- Environment-based secret management.

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React |
| Language | TypeScript |
| Build Tool | Vite |
| Backend | Python |
| Backend Framework | FastAPI |
| Data Processing | Pandas |
| Database | Supabase |
| Authentication | Supabase Auth |
| AI Integration | Google Gemini |
| Payment Provider | Dodo Payments |
| Frontend Hosting | Vercel |
| Version Control | Git & GitHub |

---

## 📁 Project Structure

```text
CleanData-Studio/
│
├── .github/
│   └── workflows/
│
├── backend/
│   ├── app/
│   │   ├── services/
│   │   │   ├── cleaners/
│   │   │   └── pipeline.py
│   │   └── ...
│   └── ...
│
├── database/
│
├── docs/
│   ├── deployment.md
│   └── ...
│
├── fixtures/
│   └── ...
│
├── public/
│   ├── robots.txt
│   ├── sitemap.xml
│   └── ...
│
├── src/
│   ├── components/
│   │
│   ├── lib/
│   │   └── cleaner/
│   │       ├── engine.ts
│   │       ├── operations.ts
│   │       ├── validators.ts
│   │       ├── types.ts
│   │       ├── exporter.ts
│   │       └── parser.ts
│   │
│   └── ...
│
├── supabase/
│   └── migrations/
│
├── .env.example
├── package.json
├── bun.lock
├── requirements.txt
├── vercel.json
└── README.md
```

*Note: This is a high-level repository structure. Some folders are abbreviated; refer to the actual repository for the complete file listing.*

---

## 🧹 Cleaning Architecture

CleanData Studio uses two complementary processing environments.

### 1. Browser Cleaning Engine

Located in:

`src/lib/cleaner/`

The TypeScript engine handles supported cleaning operations directly in the browser.

Main modules:

- `engine.ts` — Cleaning execution and orchestration.
- `operations.ts` — Cleaning operation implementations.
- `validators.ts` — Data validation.
- `types.ts` — Shared TypeScript definitions.
- `exporter.ts` — Cleaned data export.
- `parser.ts` — Input data parsing.

### 2. Backend Cleaning Engine

Located in:

`backend/app/services/`

The Python backend uses FastAPI and Pandas for server-side processing.

Responsibilities:
- Server-side file processing.
- Dataset validation.
- Cleaning pipelines.
- Usage and credit enforcement.
- Secure processing and export.

---

## 💳 Pricing Plans

| Plan | Price | Features |
|---|---:|---|
| Free | ₹0/month | Browser cleaning, 5 MB limit, 3 server jobs/day |
| Starter | ₹299/month | 100 credits, 25 MB limit, XLSX export |
| Pro | ₹799/month | 500 credits, 100 MB limit, REST API |
| Business | ₹1,999/month | Business-level processing and API capabilities |

### Credit Packs

| Pack | Price |
|---|---:|
| 10 Credits | ₹49 |
| 50 Credits | ₹149 |
| 150 Credits | ₹349 |
| 500 Credits | ₹899 |

One credit represents processing up to 1,000 server-side rows, subject to the applicable plan limits.

---

## 🔐 Authentication & Database

CleanData Studio uses Supabase for:

- User authentication.
- Session management.
- Database storage.
- Subscription records.
- Credit balances.
- Usage tracking.

Backend authentication verifies Supabase-issued JWTs.

---

## 💰 Payment Integration

CleanData Studio uses **Dodo Payments** for subscription and one-time credit-pack purchases.

Payment functionality includes:
- Subscription checkout.
- One-time credit purchases.
- Payment webhook processing.
- Subscription status synchronization.
- Credit allocation after verified payments.

Webhook endpoint:

```text
POST /api/v1/webhooks/payments
```

Payment secrets and product identifiers must be configured as server-side environment variables.

---

## 🔌 API

The backend exposes REST API endpoints through FastAPI.

API documentation:

```text
/api/docs
```

Main API functionality includes:
- File processing.
- Cleaning operations.
- Usage tracking.
- Billing and subscription management.
- Payment webhook handling.

API requests use the configured authentication and rate-limiting policies.

---

## ⚙️ Environment Variables

Create a `.env` file based on `.env.example`.

Example configuration:

```env
# Supabase
SUPABASE_URL=
SUPABASE_JWT_SECRET=

# Gemini
GEMINI_API_KEY=

# Application
APP_URL=
ALLOWED_ORIGIN=

# Frontend API
VITE_API_BASE_URL=/api

# Supabase Frontend
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=

# Payment Provider
PAYMENT_PROVIDER=dodo
DODO_API_KEY=
DODO_WEBHOOK_SECRET=
DODO_ENVIRONMENT=test

# Dodo Product IDs
DODO_PRODUCT_STARTER=
DODO_PRODUCT_PRO=
DODO_PRODUCT_BUSINESS=
```

**Important:** Never commit real API keys, payment credentials, JWT secrets, or private environment variables to GitHub.

Use Vercel Environment Variables for production configuration.

---

## 🚀 Local Development

### Prerequisites

- Node.js
- Bun or npm
- Python 3.10+
- Supabase project
- Required API credentials

### 1. Clone the repository

```bash
git clone https://github.com/thepark6464/CleanData-Studio.git

cd CleanData-Studio
```

### 2. Install frontend dependencies

```bash
bun install
```

Or:

```bash
npm install
```

### 3. Install backend dependencies

```bash
cd backend

pip install -r requirements.txt
```

### 4. Configure environment variables

Create the required `.env` files using `.env.example` as a reference.

### 5. Start the frontend

From the project root:

```bash
bun run dev
```

### 6. Start the backend

Use the FastAPI application entry point configured in the repository.

Example:

```bash
uvicorn app.main:app --reload
```

---

## 🌍 Deployment

CleanData Studio uses Vercel for deployment.

Production URL:

https://cleandata-studio.vercel.app/

Deployment architecture:

```text
                 USERS
                   |
                   v
          CleanData Studio
                   |
             Vercel Hosting
                   |
          +--------+--------+
          |                 |
          v                 v
      React + Vite       /api Routes
          |                 |
          |                 v
          |              FastAPI
          |                 |
          |          +------+------+
          |          |             |
          v          v             v
      Supabase    Pandas       Dodo Payments
      Auth/DB     Processing   Webhooks
```

---

## 🛡️ Security Principles

- Never expose server-side secrets in frontend code.
- Verify authentication tokens on protected backend endpoints.
- Verify payment webhook signatures.
- Enforce server-side credit and usage limits.
- Validate uploaded files and input data.
- Protect exports against spreadsheet formula injection.
- Apply configured file-retention and expiration policies.

---

## 🎯 Project Goals

CleanData Studio aims to make professional data cleaning accessible without requiring users to write complex scripts or manually manipulate spreadsheets.

The long-term goal is to provide a reliable data-cleaning platform with:

- Explainable cleaning operations.
- Reversible data transformations.
- Reliable validation.
- Developer-friendly APIs.
- Scalable SaaS infrastructure.
- Privacy-conscious data processing.

---

## 📄 License

All rights reserved unless a separate license is provided in this repository.

---

## 👨‍💻 Developer

**CleanData Studio**

GitHub: https://github.com/thepark6464/CleanData-Studio

Website: https://cleandata-studio.vercel.app/

Built to make messy data clean, structured, and reliable.
