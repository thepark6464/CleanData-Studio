# CleanData Studio — SEO, GEO & AEO Content Plan

- **Brand & Property:** CleanData Studio (`https://cleandata-studio.vercel.app/` · Support: `rayyankhaan@zohomail.in`)
- **Last Updated:** `2026-12-11`
- **Governance Rules Followed:**
  1. One primary query per page (zero keyword cannibalization across routes).
  2. One focused metadata/copy change per page per 14 days, paired with mandatory 14-day and 30-day Search Console checkpoints.
  3. Commodity test required before any new page ships (must carry at least two of: first-party deterministic results, real fixture tables/screenshots, named operator perspective, original benchmark/rule tables competitors omit).
  4. Honesty over coverage: zero invented testimonials, star ratings, enterprise certifications, or unverified statistics.

---

## 1. Existing Site Architecture & Route Status

| Page | Primary Target | Supporting Angle | Optimization Applied (`2026-12-10`) | Status |
| --- | --- | --- | --- | --- |
| `/` | `csv and excel data cleaning tool` | Deterministic quality preview, INR pricing overview | Route title/meta sync, `Organization`/`WebSite`/`SoftwareApplication` JSON-LD, question-phrased H2s, visible FAQ DOM copy, cross-links | Shipped (`2026-12-10`) |
| `/cleaner` | `clean csv online` | Zero-upload browser mode (`≤5 MB`), CSV/XLSX formula protection | Route title/meta (`index,follow`), persistent accessible H1 across loaded states, AEO browser-vs-server guide block | Shipped (`2026-12-10`) |
| `/pricing` | `data cleaning tool pricing inr` | Credit metering (`1 cr / 1,000 rows`), 12-month packs | Route title/meta, removed non-customer projection footnote, added 3 visible AEO pricing Q&As + links to `/cleaner` and `/developers` | Shipped (`2026-12-10`) |
| `/developers` | `csv cleaning rest api` | `POST /v1/clean`, `Idempotency-Key`, Python & JS examples | Fixed `api.cleandata.example` placeholder to `https://cleandata-studio.vercel.app/api/v1`, converted CTA to crawlable `AppLink`, added API FAQ block | Shipped (`2026-12-10`) |
| `/about` | `cleandata studio` | CleanData Studio brand, support channel (`rayyankhaan@zohomail.in`), zero AI model training | Route `AboutPage` JSON-LD, question H2 + concise entity summary, added `/cleaner` & `/developers` links | Shipped (`2026-12-10`) |
| `/contact` | `contact cleandata studio` | Official support email (`rayyankhaan@zohomail.in`) & self-service Dodo billing verification | Route `ContactPage` JSON-LD, quick internal links to core public routes | Shipped (`2026-12-10`) |
| `/privacy` | `cleandata studio privacy policy` | Local-only browser mode vs 24h server deletion | Unique `<title>`, `<meta name="description">`, `BreadcrumbList` JSON-LD | Shipped (`2026-12-10`) |
| `/terms` | `cleandata studio terms and conditions` | Acceptable use, credit validity, API key safety | Unique `<title>`, `<meta name="description">`, `BreadcrumbList` JSON-LD | Shipped (`2026-12-10`) |
| `/refund-policy` | `cleandata studio refund policy` | Auto-refunds on failed jobs, subscription cancellation rules | Unique `<title>`, `<meta name="description">`, `BreadcrumbList` JSON-LD | Shipped (`2026-12-10`) |
| `/auth`, `/dashboard/*`, `/404` | Not search targets | Private workspace / error states | Enforced `noindex,nofollow` + `robots.txt` `Disallow:` | Done |

---

## 2. Commodity Test Audit (Why CleanData Studio Pages Are Distinct)

Every commercial/product page passes at least two commodity checks using real first-party system artifacts:
1. **First-party live fixture calculation (`/`)**: Real before/after deterministic computation on `fixtures/messy_customers.csv` (exact quality scores, fixed row counts, cell-level diff preview).
2. **Real operational specifications (`/cleaner`, `/pricing`, `/developers`)**: Documented encoding detection (`UTF-8`, `UTF-8 BOM`, `Windows-1252`), zero XLSX formula evaluation, default formula-injection prefix escaping (`=`, `+`, `-`, `@`, `\t`, `\r`), credit formula (`ceil(rows / 1000)`), and exact `cd_live_...` HMAC-SHA256 key handling.
3. **Transparent support & Dodo billing reconciliation (`/about`, `/contact`, legal pages)**: Publishes `CleanData Studio` brand details, working support email (`rayyankhaan@zohomail.in`), pending statutory disclosure placeholders, and Dodo Payments billing reconciliation.

---

## 3. Future Content & Use-Case Backlog (Hold Until Search Console Data Arrives)

Do **not** publish new pages during the 14-day measurement window ending `2026-12-24`. Once Google Search Console impressions/clicks accumulate, validate live SERP intent first, then evaluate in priority order:

1. **Use-case guide (under `/cleaner` or dedicated route): Handling Ambiguous Dates (`DD/MM` vs `MM/DD`) & Formula Injection Before CRM Imports**
   - *Targets:* `fix date format in csv before import`, `csv formula injection prevention` (`Not researched`)
   - *Commodity proof:* Before/after examples using `fixtures/ambiguous_dates.csv` and deterministic parser behavior table.
   - *Status:* `Waiting for Search Console baseline`
2. **CRM Import Readiness Checklist (`/guides/clean-csv-for-crm-import` or expanded `/cleaner` docs)**
   - *Targets:* `clean csv for crm import`, `normalize +91 phone numbers csv` (`Not researched`)
   - *Commodity proof:* Exact regex/syntax rules for email validation and `+91` mobile normalization without corrupting international numbers.
   - *Status:* `Waiting for Search Console baseline`
3. **REST API Batch Automation Cookbook (expansion inside `/developers`)**
   - *Targets:* `idempotent csv cleaning api python` (`Not researched`)
   - *Commodity proof:* Full retry-safe `Idempotency-Key` pattern, rate-limit header table (`429`, `Retry-After`), and real JSON response schemas.
   - *Status:* `Proposed after 30-day checkpoint (2027-01-09)`
