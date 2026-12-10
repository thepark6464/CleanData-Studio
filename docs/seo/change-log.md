# CleanData Studio — SEO Change Log & Checkpoint Governance

- **Property:** `https://cleandata-studio.vercel.app/`
- **Deploy / Baseline Date:** `2026-12-10`
- **14-Day Checkpoint Due:** `2026-12-24`
- **30-Day Checkpoint Due:** `2027-01-09`
- **Baseline Search Console Metrics:** `No baseline Search Console CSV available at ship time (2026-12-10). Record 14-day pre-deploy clicks/impressions/CTR/average position immediately after verifying Google Search Console.`

---

## 1. Change Discipline & Revert Policy

1. Do **not** deploy another title, meta description, or copy experiment to any page listed below before its `2026-12-24` (14-day) checkpoint—and wait until `2027-01-09` (30-day) if clicks/impressions remain volatile.
2. **Before diagnosing any traffic drop**, check Google Search Status Dashboard for core updates, spam updates, or indexing incidents running between `2026-12-10` and `2026-12-24`.
3. **Mandatory Revert Rule:** If organic Search Console clicks to an edited page drop by **more than 30%** vs. the 14 days prior to `2026-12-10` (with no active Google core/spam update), revert **only** the title/meta/copy change for that route using git history and hold further edits until `2027-01-09`.

---

## 2. Logged Changes (`2026-12-10`)

| Page / Asset | Exact Change Shipped | Primary Target Query | Check Dates | Metric to Inspect | Revert Action if >30% Click Drop |
| --- | --- | --- | --- | --- | --- |
| Site-wide Technical (`index.html`, `routeMeta.ts`, `robots.txt`, `sitemap.xml`, `og-card.svg`) | Replaced `FAQPage` rich-result schema with verified `Organization` + `WebSite` + `SoftwareApplication` graph; added per-route title/description/OG/Twitter/canonical/`robots`/`BreadcrumbList` updates; added `Disallow: /api/` in `robots.txt`; updated `og:image`/`twitter:image` to absolute `https://cleandata-studio.vercel.app/og-card.svg`; added semantic fallback markup inside `#root`. | All indexable routes | `2026-12-24` & `2027-01-09` | Search Console Coverage, Enhancements, Impressions & Clicks site-wide | Revert `index.html` static head & `src/lib/seo/routeMeta.ts` title/meta map while keeping `robots.txt`, `sitemap.xml`, and `noindex` safety fixes. |
| `/` (`LandingPage.tsx`) | Assigned homepage title/meta (`csv and excel data cleaning tool`); updated two section H2s to question phrasing (`What does deterministic data cleaning fix automatically?`, `How does CleanData Studio clean a CSV or Excel file?`) with answer-first copy & internal links; kept closed FAQ answers in DOM (`hidden` class toggle). | `csv and excel data cleaning tool` | `2026-12-24` & `2027-01-09` | Search Console clicks, impressions & avg position for `/` | Revert homepage title/description in `routeMeta.ts` / `index.html` and restore original H2 phrasing in `LandingPage.tsx`. |
| `/cleaner` (`CleanerPage.tsx`) | Assigned route-specific title/meta (`clean csv online`); preserved permanent H1 (`Online CSV and Excel Data Cleaner`) across empty & loaded states; added AEO browser-vs-server helper guide + links below dropzone. | `clean csv online` | `2026-12-24` & `2027-01-09` | Search Console indexing & clicks for `/cleaner` | Revert `/cleaner` title/meta in `routeMeta.ts` and dropzone guide block in `CleanerPage.tsx`. |
| `/pricing` (`PricingPage.tsx`) | Assigned pricing title/meta (`data cleaning tool pricing inr`); removed non-customer `Illustrative Revenue Benchmarks` note; added 3 visible Pricing & Credit AEO questions + cross-links. | `data cleaning tool pricing inr` | `2026-12-24` & `2027-01-09` | Search Console impressions & clicks for `/pricing` | Revert `/pricing` title/meta in `routeMeta.ts` cleanly. |
| `/developers` (`DevelopersPage.tsx`) | Assigned API title/meta (`csv cleaning rest api`); fixed placeholder `api.cleandata.example` URLs in Python/JS examples to `https://cleandata-studio.vercel.app/api/v1`; changed CTA button to crawlable `AppLink`; added 3 API AEO questions. | `csv cleaning rest api` | `2026-12-24` & `2027-01-09` | Search Console indexing & clicks for `/developers` | Keep real `api/v1` endpoint fix unconditionally; revert only `/developers` title/meta if CTR drops >30%. |
| `/about`, `/contact`, `/privacy`, `/terms`, `/refund-policy` | Assigned unique per-route titles/descriptions/Breadcrumbs, question H2 on `/about`, and internal navigation footer links on `/contact`. | Brand & legal navigational queries | `2026-12-24` & `2027-01-09` | Search Console indexed count & brand impressions | Revert affected route entry in `src/lib/seo/routeMeta.ts`. |
