# CleanData Studio — Keyword Map & Search Intent Registry

- **Property:** `https://cleandata-studio.vercel.app/`
- **Primary Geo / Commercial Focus:** India (`en-IN`, INR billing via Dodo Payments), secondary international English (`en`)
- **Keyword Research Source & Date:** No Google Search Console export (`search-console.csv`) or paid keyword research tool export (`keywords.csv`) was present in the repository as of `2026-12-10`. Per CleanData Studio SEO hygiene rules, zero search volumes, keyword difficulty (KD), or CPC values are fabricated—all unverified metrics are recorded as `Not researched`.

---

## 1. Public Indexable Pages (Strict One Primary Query Per Page)

| Page | Primary Query | Volume / KD / CPC | Supporting Queries | Search Intent | Must Not Target (Cannibalization Guard) |
| --- | --- | --- | --- | --- | --- |
| `/` | `csv and excel data cleaning tool` | Not researched | `clean messy spreadsheets before import`, `deterministic spreadsheet cleaner` | Commercial / Product overview | Exact-match `clean csv online` (owned by `/cleaner`) or `pricing` queries (owned by `/pricing`) |
| `/cleaner` | `clean csv online` | Not researched | `clean excel file in browser`, `remove duplicates csv online no upload`, `fix ambiguous dates csv` | Transactional / Tool | General pricing or REST API documentation queries |
| `/pricing` | `data cleaning tool pricing inr` | Not researched | `csv cleaner credit packs`, `spreadsheet cleaning subscription india` | Commercial / Pricing | Interactive cleaner tool queries |
| `/developers` | `csv cleaning rest api` | Not researched | `fastapi spreadsheet cleaning api`, `batch clean xlsx api` | Technical / Developer adoption | Browser-local manual tool queries |
| `/about` | `cleandata studio` | Not researched | `who operates cleandata studio`, `deterministic spreadsheet cleaning platform` | Navigational / Brand E-E-A-T | Product tool or API endpoint terms |
| `/contact` | `contact cleandata studio` | Not researched | `cleandata studio billing verification`, `pathan rayyan khan cleandata studio` | Navigational / Support & compliance | Product pricing or cleaner keywords |
| `/privacy` | `cleandata studio privacy policy` | Not researched | `browser local csv processing privacy`, `spreadsheet file retention policy` | Trust / Legal | Product conversion queries |
| `/terms` | `cleandata studio terms and conditions` | Not researched | `cleandata api acceptable use`, `credit validity terms` | Trust / Legal | Pricing comparison queries |
| `/refund-policy` | `cleandata studio refund policy` | Not researched | `cancel cleandata subscription`, `credit pack refund policy` | Trust / Billing policy | Subscription plan purchase queries |

---

## 2. Private & Utility Routes (`noindex,nofollow`)

| Route | Search Target Status | Indexability Directive | Rationale |
| --- | --- | --- | --- |
| `/auth` | Not a search target | `noindex,nofollow` | Login, signup, and password reset form |
| `/dashboard` | Not a search target | `noindex,nofollow` | Authenticated job history & credit summary |
| `/dashboard/billing` | Not a search target | `noindex,nofollow` | Private checkout, Dodo payment verification & wallet ledger |
| `/dashboard/api-keys` | Not a search target | `noindex,nofollow` | Private `cd_live_...` API key management |
| `/dashboard/settings` | Not a search target | `noindex,nofollow` | Authenticated defaults & account deletion actions |
| `/404` | Not a search target | `noindex,nofollow` | Error page; canonical tag omitted |

---

## 3. Still to Research (Seed Backlog for Next Search Console / Keyword Pull)

Collect India (`IN`) and global English (`US`, `UK` spelling variants like `data cleansing`) Search Console and keyword metrics before launching any new landing pages:

- **Workbench (`/cleaner`)**: `clean csv online free`, `remove duplicate rows csv`, `fix date format dd mm yyyy csv`, `csv formula injection cleaner`, `data cleansing tool online`
- **API (`/developers`)**: `csv validation api`, `excel cleaning api python`, `bulk spreadsheet normalization api`
- **India SMB / CRM Workflows**: `format +91 phone numbers csv`, `clean hubspot import csv`, `zoho crm csv cleaner`
