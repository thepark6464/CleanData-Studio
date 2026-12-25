import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildRouteJsonLd,
  clearManagedSeoMetadata,
  DEFAULT_SOCIAL_IMAGE,
  getCanonicalUrl,
  isNoIndexRoute,
  PRODUCTION_ORIGIN,
  ROUTE_JSONLD_SCRIPT_ID,
  ROUTE_METADATA,
  syncRouteSeoMetadata,
} from '../lib/seo/routeMeta';
import type { AppRoute } from '../lib/router';
import {
  buildIndexNowPayload,
  extractUrlsFromSitemap,
  isAllowedPublicUrl,
  resolveIndexNowKey,
} from '../../scripts/indexnow-submit.mjs';

const ROOT_DIR = path.resolve(__dirname, '../..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

interface MockElement {
  tagName: string;
  attributes: Map<string, string>;
  textContent: string | null;
  setAttribute: (name: string, value: string) => void;
  getAttribute: (name: string) => string | null;
  remove: () => void;
}

function createMockDocument() {
  const children: MockElement[] = [];

  const createEl = (tagName: string): MockElement => {
    const attributes = new Map<string, string>();
    const el: MockElement = {
      tagName: tagName.toLowerCase(),
      attributes,
      textContent: null,
      setAttribute(name: string, value: string) {
        attributes.set(name, value);
      },
      getAttribute(name: string) {
        return attributes.get(name) ?? null;
      },
      remove() {
        const idx = children.indexOf(el);
        if (idx >= 0) children.splice(idx, 1);
      },
    };
    return el;
  };

  const head = {
    ownerDocument: null as unknown as { createElement: (tag: string) => MockElement },
    appendChild(el: MockElement) {
      children.push(el);
      return el;
    },
    querySelectorAll(selector: string) {
      if (selector === 'link[rel="canonical"]') {
        return children.filter(
          (el) => el.tagName === 'link' && el.getAttribute('rel') === 'canonical',
        );
      }
      if (selector === `script#${ROUTE_JSONLD_SCRIPT_ID}`) {
        return children.filter(
          (el) => el.tagName === 'script' && el.getAttribute('id') === ROUTE_JSONLD_SCRIPT_ID,
        );
      }
      const metaMatch = /^meta\[(name|property)="([^"]+)"\]$/.exec(selector);
      if (metaMatch) {
        const [, attr, val] = metaMatch;
        return children.filter(
          (el) => el.tagName === 'meta' && el.getAttribute(attr) === val,
        );
      }
      return [];
    },
  };

  const doc = {
    title: '',
    head,
    createElement: createEl,
  };
  head.ownerDocument = doc;

  const getMeta = (attr: 'name' | 'property', val: string) =>
    children
      .find((el) => el.tagName === 'meta' && el.getAttribute(attr) === val)
      ?.getAttribute('content') ?? null;

  return {
    doc: doc as unknown as Document,
    getTitle: () => doc.title,
    getCanonical: () =>
      children
        .find((el) => el.tagName === 'link' && el.getAttribute('rel') === 'canonical')
        ?.getAttribute('href') ?? null,
    getCanonicalCount: () =>
      children.filter((el) => el.tagName === 'link' && el.getAttribute('rel') === 'canonical').length,
    getMeta,
    getOgUrl: () => getMeta('property', 'og:url'),
    getRobots: () => getMeta('name', 'robots'),
    getRouteJsonLd: () => {
      const script = children.find(
        (el) => el.tagName === 'script' && el.getAttribute('id') === ROUTE_JSONLD_SCRIPT_ID,
      );
      return script?.textContent ? JSON.parse(script.textContent) : null;
    },
    getRouteJsonLdCount: () =>
      children.filter(
        (el) => el.tagName === 'script' && el.getAttribute('id') === ROUTE_JSONLD_SCRIPT_ID,
      ).length,
  };
}

describe('Technical SEO, GEO & AEO Foundations', () => {
  it('sitemap.xml contains valid absolute production URLs for all public pages and real lastmod dates', () => {
    const sitemapXml = fs.readFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), 'utf8');
    expect(sitemapXml).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    expect(sitemapXml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(sitemapXml).toContain('</urlset>');

    const urls = extractUrlsFromSitemap(sitemapXml);
    const expectedPublicUrls = [
      `${PRODUCTION_ORIGIN}/`,
      `${PRODUCTION_ORIGIN}/cleaner`,
      `${PRODUCTION_ORIGIN}/pricing`,
      `${PRODUCTION_ORIGIN}/developers`,
      `${PRODUCTION_ORIGIN}/about`,
      `${PRODUCTION_ORIGIN}/contact`,
      `${PRODUCTION_ORIGIN}/privacy`,
      `${PRODUCTION_ORIGIN}/terms`,
      `${PRODUCTION_ORIGIN}/refund-policy`,
      `${PRODUCTION_ORIGIN}/guides/`,
      `${PRODUCTION_ORIGIN}/guides/how-to-clean-messy-excel-data/`,
      `${PRODUCTION_ORIGIN}/guides/remove-duplicate-rows-from-csv/`,
      `${PRODUCTION_ORIGIN}/guides/prepare-customer-data-for-crm-import/`,
      `${PRODUCTION_ORIGIN}/guides/csv-vs-xlsx/`,
    ];

    expect(urls).toEqual(expectedPublicUrls);
    expect(urls.some((u: string) => /\/(auth|dashboard|404)/.test(u))).toBe(false);

    const lastmods = Array.from(sitemapXml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)).map(
      (m) => m[1],
    );
    expect(lastmods).toHaveLength(expectedPublicUrls.length);
    for (const dateStr of lastmods) {
      expect(dateStr).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(dateStr))).toBe(false);
    }
  });

  it('robots.txt allows public pages and render assets while disallowing /auth, /dashboard, and /api/', () => {
    const robotsTxt = fs.readFileSync(path.join(PUBLIC_DIR, 'robots.txt'), 'utf8');
    const lines = robotsTxt.split(/\r?\n/).map((line) => line.trim());

    expect(lines).toContain('User-agent: *');
    expect(lines).toContain(`Sitemap: ${PRODUCTION_ORIGIN}/sitemap.xml`);

    for (const pathItem of [
      '/',
      '/cleaner',
      '/pricing',
      '/developers',
      '/about',
      '/contact',
      '/privacy',
      '/terms',
      '/refund-policy',
      '/assets/',
      '/favicon.svg',
      '/og-card.svg',
    ]) {
      expect(lines).toContain(`Allow: ${pathItem}`);
    }

    expect(lines).toContain('Disallow: /auth');
    expect(lines).toContain('Disallow: /dashboard');
    expect(lines).toContain('Disallow: /dashboard/');
    expect(lines).toContain('Disallow: /api/');
    expect(lines.some((l) => l.startsWith('Disallow: /assets'))).toBe(false);
  });

  it('provides unique titles, descriptions, index/noindex directives, and schemas across all routes', () => {
    const publicRoutes: AppRoute[] = [
      '/',
      '/cleaner',
      '/pricing',
      '/developers',
      '/about',
      '/contact',
      '/privacy',
      '/terms',
      '/refund-policy',
    ];

    const titles = new Set<string>();
    const descriptions = new Set<string>();

    for (const route of publicRoutes) {
      expect(isNoIndexRoute(route)).toBe(false);
      expect(getCanonicalUrl(route)).toBe(
        route === '/' ? `${PRODUCTION_ORIGIN}/` : `${PRODUCTION_ORIGIN}${route}`,
      );
      const meta = ROUTE_METADATA[route];
      expect(meta.robots).toBe('index,follow');
      expect(meta.title.length).toBeGreaterThanOrEqual(45);
      expect(meta.title.length).toBeLessThanOrEqual(65);
      expect(meta.description.length).toBeGreaterThanOrEqual(120);
      expect(meta.description.length).toBeLessThanOrEqual(165);
      titles.add(meta.title);
      descriptions.add(meta.description);

      const schema = buildRouteJsonLd(route) as { '@graph': Array<{ '@type': string }> } | null;
      expect(schema).not.toBeNull();
      expect(schema?.['@graph'].some((item) => item['@type'] === 'BreadcrumbList')).toBe(true);
    }

    expect(titles.size).toBe(publicRoutes.length);
    expect(descriptions.size).toBe(publicRoutes.length);

    const noIndexRoutes: AppRoute[] = [
      '/auth',
      '/dashboard',
      '/dashboard/billing',
      '/dashboard/api-keys',
      '/dashboard/settings',
      '/404',
    ];

    for (const route of noIndexRoutes) {
      expect(isNoIndexRoute(route)).toBe(true);
      expect(ROUTE_METADATA[route].robots).toBe('noindex,nofollow');
      expect(buildRouteJsonLd(route)).toBeNull();
    }
    expect(isNoIndexRoute('/dashboard/custom-subroute')).toBe(true);
    expect(getCanonicalUrl('/404')).toBeNull();
  });

  it('updates titles, social cards, canonicals, robots, and JSON-LD dynamically on navigation cleanly', () => {
    const mock = createMockDocument();

    syncRouteSeoMetadata('/cleaner', mock.doc);
    expect(mock.getTitle()).toBe(ROUTE_METADATA['/cleaner'].title);
    expect(mock.getCanonical()).toBe(`${PRODUCTION_ORIGIN}/cleaner`);
    expect(mock.getOgUrl()).toBe(`${PRODUCTION_ORIGIN}/cleaner`);
    expect(mock.getMeta('property', 'og:image')).toBe(DEFAULT_SOCIAL_IMAGE);
    expect(mock.getMeta('name', 'twitter:image')).toBe(DEFAULT_SOCIAL_IMAGE);
    expect(mock.getRobots()).toBe('index,follow');
    expect(mock.getRouteJsonLdCount()).toBe(1);

    // Navigate to /auth -> must set noindex,nofollow and remove route JSON-LD
    syncRouteSeoMetadata('/auth', mock.doc);
    expect(mock.getCanonical()).toBe(`${PRODUCTION_ORIGIN}/auth`);
    expect(mock.getRobots()).toBe('noindex,nofollow');
    expect(mock.getRouteJsonLd()).toBeNull();

    // Navigate back to /pricing -> restores index,follow, updates title/canonical without duplicate tags
    syncRouteSeoMetadata('/pricing', mock.doc);
    expect(mock.getTitle()).toBe(ROUTE_METADATA['/pricing'].title);
    expect(mock.getCanonical()).toBe(`${PRODUCTION_ORIGIN}/pricing`);
    expect(mock.getCanonicalCount()).toBe(1);
    expect(mock.getOgUrl()).toBe(`${PRODUCTION_ORIGIN}/pricing`);
    expect(mock.getRobots()).toBe('index,follow');
    expect(mock.getRouteJsonLdCount()).toBe(1);

    // Navigate to /404 -> removes canonical & og:url, applies noindex,nofollow
    syncRouteSeoMetadata('/404', mock.doc);
    expect(mock.getCanonical()).toBeNull();
    expect(mock.getOgUrl()).toBeNull();
    expect(mock.getRobots()).toBe('noindex,nofollow');

    clearManagedSeoMetadata(mock.doc);
    expect(mock.getCanonical()).toBeNull();
    expect(mock.getOgUrl()).toBeNull();
    expect(mock.getRobots()).toBeNull();
    expect(mock.getRouteJsonLd()).toBeNull();
  });

  it('index.html has verified Google tag, absolute social image URLs, support JSON-LD, and clean branding without personal name', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    expect(html).toContain(
      '<meta name="google-site-verification" content="Gfh4VdN9O51e-2q6U8_HP4AQgKBZAtzdEZeb26JY9Ms" />',
    );
    expect(
      fs.existsSync(path.join(PUBLIC_DIR, 'googled2b7f603a3d8a520.html')),
    ).toBe(true);
    expect(html).toContain(`content="${DEFAULT_SOCIAL_IMAGE}"`);
    expect(html).not.toContain('FAQPage');
    expect(html).not.toContain('aggregateRating');
    expect(html.toLowerCase()).not.toContain('pathan rayyan khan');

    const jsonLdMatch = /<script id="cleandata-base-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(
      html,
    );
    expect(jsonLdMatch).not.toBeNull();
    const parsed = JSON.parse(jsonLdMatch![1]) as {
      '@context': string;
      '@graph': Array<Record<string, unknown>>;
    };
    const types = parsed['@graph'].map((n) => n['@type']);
    expect(types).toContain('Organization');
    expect(types).toContain('WebSite');
    expect(types).toContain('SoftwareApplication');

    const org = parsed['@graph'].find((n) => n['@type'] === 'Organization') as
      | {
          name?: string;
          legalName?: string;
          email?: string;
          contactPoint?: { contactType?: string; email?: string; url?: string };
        }
      | undefined;
    expect(org?.name).toBe('CleanData Studio');
    expect(org?.legalName).toBeUndefined();
    expect(org?.email).toBe('mailto:rayyankhaan@zohomail.in');
    expect(org?.contactPoint?.email).toBe('rayyankhaan@zohomail.in');
    expect(org?.contactPoint?.contactType).toBe('customer support');

    for (const [routeKey, meta] of Object.entries(ROUTE_METADATA)) {
      expect(meta.title.toLowerCase(), `${routeKey} title must not contain personal name`).not.toContain(
        'pathan rayyan khan',
      );
      expect(
        meta.description.toLowerCase(),
        `${routeKey} description must not contain personal name`,
      ).not.toContain('pathan rayyan khan');
    }

    const keywordMap = fs.readFileSync(path.join(ROOT_DIR, 'docs/seo/keyword-map.md'), 'utf8');
    const contentPlan = fs.readFileSync(path.join(ROOT_DIR, 'docs/seo/content-plan.md'), 'utf8');
    expect(keywordMap.toLowerCase()).not.toContain('pathan rayyan khan');
    expect(contentPlan.toLowerCase()).not.toContain('pathan rayyan khan');
    expect(contentPlan).toContain('2026-12-24');
    expect(contentPlan).toContain('2027-01-09');
  });

  it('IndexNow key file matches submission helper, stays out of src/ client bundle, and rejects private URLs', () => {
    const resolvedKey = resolveIndexNowKey(PUBLIC_DIR, {});
    expect(resolvedKey).toMatch(/^[a-f0-9]{32}$/);

    const vercelConfig = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'),
    ) as { rewrites: Array<{ source: string; destination: unknown }> };
    const matched = vercelConfig.rewrites.find((rule) =>
      new RegExp(`^${rule.source}$`).test(`/${resolvedKey}.txt`),
    );
    expect(matched?.destination).toEqual({ service: 'app' });

    const srcFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (!full.endsWith('seo.test.ts')) srcFiles.push(full);
      }
    };
    walk(path.join(ROOT_DIR, 'src'));
    for (const file of srcFiles) {
      expect(fs.readFileSync(file, 'utf8')).not.toContain(resolvedKey);
    }

    expect(isAllowedPublicUrl(`${PRODUCTION_ORIGIN}/cleaner`)).toBe(true);
    expect(isAllowedPublicUrl(`${PRODUCTION_ORIGIN}/auth`)).toBe(false);
    expect(isAllowedPublicUrl(`${PRODUCTION_ORIGIN}/dashboard/billing`)).toBe(false);
    expect(isAllowedPublicUrl(`${PRODUCTION_ORIGIN}/api/v1/clean`)).toBe(false);
    expect(isAllowedPublicUrl('https://evil.example/cleaner')).toBe(false);

    const sitemapUrls = extractUrlsFromSitemap(
      fs.readFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), 'utf8'),
    );
    const payload = buildIndexNowPayload({
      key: resolvedKey,
      urls: [...sitemapUrls, '/cleaner'],
    });
    expect(payload.host).toBe('cleandata-studio.vercel.app');
    expect(payload.keyLocation).toBe(`${PRODUCTION_ORIGIN}/${resolvedKey}.txt`);
    expect(payload.urlList).toHaveLength(sitemapUrls.length);

    expect(() =>
      buildIndexNowPayload({
        key: resolvedKey,
        urls: [`${PRODUCTION_ORIGIN}/dashboard/billing`],
      }),
    ).toThrow(/Refusing to submit private/);
  });
});
