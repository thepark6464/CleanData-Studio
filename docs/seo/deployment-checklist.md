# CleanData Studio — Post-Deployment SEO, GEO & AEO Checklist

Run this checklist immediately after deploying to Vercel (`https://cleandata-studio.vercel.app/`).

---

## 1. Live HTTP & Asset Verification

Run from any shell with public network access after Vercel deployment completes:

```bash
curl -I https://cleandata-studio.vercel.app/
curl -I https://cleandata-studio.vercel.app/cleaner
curl -I https://cleandata-studio.vercel.app/pricing
curl -I https://cleandata-studio.vercel.app/developers
curl -s https://cleandata-studio.vercel.app/robots.txt
curl -s https://cleandata-studio.vercel.app/sitemap.xml
curl -s https://cleandata-studio.vercel.app/c7e94a18d2b54f0391a6e82c4b7d30f5.txt
curl -s https://cleandata-studio.vercel.app/googled2b7f603a3d8a520.html
curl -I https://cleandata-studio.vercel.app/og-card.svg
curl -s https://cleandata-studio.vercel.app/api/health
```

Confirm:
- Every public route returns HTTP `200`.
- `robots.txt`, `sitemap.xml`, `c7e94a18d2b54f0391a6e82c4b7d30f5.txt`, `googled2b7f603a3d8a520.html`, and `og-card.svg` serve cleanly with HTTP `200` (never intercepted by the SPA rewrite).
- `/api/health` responds cleanly from FastAPI.

---

## 2. Google Search Console

1. Open Google Search Console for `https://cleandata-studio.vercel.app/` (both `<meta name="google-site-verification" content="Gfh4VdN9O51e-2q6U8_HP4AQgKBZAtzdEZeb26JY9Ms" />` and `/googled2b7f603a3d8a520.html` are present in production output).
2. Submit sitemap URL: `https://cleandata-studio.vercel.app/sitemap.xml`.
3. Run **URL Inspection** -> **Test Live URL** on:
   - `/`
   - `/cleaner`
   - `/pricing`
   - `/developers`
4. Inspect the rendered screenshot and HTML in Search Console to confirm JS execution renders page headings, route `<title>`, canonical link, and `index,follow` robots tag cleanly.
5. Export the baseline 14-day Performance report (clicks, impressions, CTR, average position) into `docs/seo/change-log.md` for comparison on **`2026-12-24`**.

---

## 3. Bing Webmaster Tools & IndexNow

1. Verify `https://cleandata-studio.vercel.app/` in Bing Webmaster Tools (either import from Search Console or verify ownership).
2. Submit `https://cleandata-studio.vercel.app/sitemap.xml` inside Bing Webmaster Tools.
3. Verify the IndexNow submission payload first:
   ```bash
   node scripts/indexnow-submit.mjs --dry-run
   ```
4. Submit all updated public URLs to IndexNow after deploy:
   ```bash
   node scripts/indexnow-submit.mjs
   ```
5. Confirm HTTP `200` or `202` response from `https://api.indexnow.org/indexnow` and confirm `https://cleandata-studio.vercel.app/c7e94a18d2b54f0391a6e82c4b7d30f5.txt` is publicly accessible.

---

## 4. Structured Data & Social Preview Validation

1. **Schema Markup Validator (`validator.schema.org`):**
   - Test `https://cleandata-studio.vercel.app/`, `/cleaner`, `/pricing`, and `/developers`.
   - Confirm zero JSON syntax errors and clean `Organization`, `WebSite`, `SoftwareApplication`, `BreadcrumbList`, and `WebPage`/`AboutPage`/`ContactPage` graphs.
2. **Google Rich Results Test (`search.google.com/test/rich-results`):**
   - Confirm no schema warnings or unverified review/FAQ rich-result spam.
3. **OpenGraph & X/Twitter Card Debuggers:**
   - Verify `https://cleandata-studio.vercel.app/og-card.svg` (`1200x630`) loads over HTTPS. (Note: if a downstream social network requires raster PNG instead of SVG for link previews, rasterize `public/og-card.svg` to `public/og-card.png` and point `og:image` / `twitter:image` to the PNG in a later scheduled update.)

---

## 5. Performance & Mobile Rendering

1. Run Google PageSpeed Insights (`pagespeed.web.dev`) for mobile and desktop on `/` and `/cleaner`.
2. Check Largest Contentful Paint (LCP), Cumulative Layout Shift (CLS — brand icons now include explicit `width`/`height` HTML attributes), and Interaction to Next Paint (INP).
3. Verify in Search Console -> **Experience** / **Mobile** checks that interactive tables and navigation drawers do not cause horizontal overflow.
