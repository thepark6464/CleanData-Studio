# Technical SEO & IndexNow Submission Guide

This document describes the technical SEO foundations implemented for CleanData Studio (`https://cleandata-studio.vercel.app`) and how to submit changed public URLs via IndexNow.

## 1. Static Crawl Files

- **`public/sitemap.xml`**: Lists all public, indexable routes with absolute `https://cleandata-studio.vercel.app` URLs and real `lastmod` dates:
  - `/`
  - `/cleaner`
  - `/pricing`
  - `/developers`
  - `/about`
  - `/contact`
  - `/privacy`
  - `/terms`
  - `/refund-policy`
- **`public/robots.txt`**: Explicitly allows the public pages above, disallows `/auth`, `/dashboard`, and `/dashboard/`, and declares `Sitemap: https://cleandata-studio.vercel.app/sitemap.xml`.

## 2. Route-Aware Canonical & `noindex` Metadata

- **`src/lib/seo/routeMeta.ts`** (wired in `src/App.tsx`):
  - Sets `<link rel="canonical">` and `<meta property="og:url">` dynamically on every route navigation using `https://cleandata-studio.vercel.app`.
  - Sets `<meta name="robots" content="noindex,nofollow">` on `/auth`, `/dashboard`, all `/dashboard/*` subroutes, and `/404`.
  - Removes `<meta name="robots">` when navigating back to an indexable public page, and removes `<link rel="canonical">` / `og:url` on `/404`.

## 3. Manual IndexNow Usage

The verification key file is hosted as a static `.txt` file under `public/` so Vercel serves it directly at the site root (`https://cleandata-studio.vercel.app/<key>.txt`). Client-side React code in `src/` never imports or exposes this key.

The submission script (`scripts/indexnow-submit.mjs`) **only runs manually**—it is never executed during `npm run build` or runtime page loads, and it refuses any private/auth/dashboard/API URLs.

### Dry-Run (Inspect Payload Without Network Call)

```bash
node scripts/indexnow-submit.mjs --dry-run
```

### Submit All Public Sitemap URLs After a Meaningful Deploy

```bash
node scripts/indexnow-submit.mjs
```

### Submit Specific Changed Public URLs

```bash
node scripts/indexnow-submit.mjs --url /cleaner --url /pricing
```

### Optional Environment Overrides

- `INDEXNOW_KEY`: Optional explicit key override (must match `public/<INDEXNOW_KEY>.txt` and its contents).
- `INDEXNOW_ENDPOINT`: Optional IndexNow API endpoint override (defaults to `https://api.indexnow.org/indexnow`).
