import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clearManagedSeoMetadata,
  getCanonicalUrl,
  isNoIndexRoute,
  PRODUCTION_ORIGIN,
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
    head,
    createElement: createEl,
  };
  head.ownerDocument = doc;

  return {
    doc: doc as unknown as Document,
    getCanonical: () =>
      children.find((el) => el.tagName === 'link' && el.getAttribute('rel') === 'canonical')?.getAttribute('href') ??
      null,
    getCanonicalCount: () =>
      children.filter((el) => el.tagName === 'link' && el.getAttribute('rel') === 'canonical').length,
    getOgUrl: () =>
      children.find((el) => el.tagName === 'meta' && el.getAttribute('property') === 'og:url')?.getAttribute('content') ??
      null,
    getRobots: () =>
      children.find((el) => el.tagName === 'meta' && el.getAttribute('name') === 'robots')?.getAttribute('content') ??
      null,
  };
}

describe('Step 1 Technical SEO Foundations', () => {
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

  it('robots.txt uses absolute Sitemap URL, allows public pages, and disallows auth/dashboard only', () => {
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
    ]) {
      expect(lines).toContain(`Allow: ${pathItem}`);
    }

    expect(lines).toContain('Disallow: /auth');
    expect(lines).toContain('Disallow: /dashboard');
    expect(lines).toContain('Disallow: /dashboard/');
    expect(lines.some((l) => l.startsWith('Disallow: /assets') || l.startsWith('Disallow: /api'))).toBe(
      false,
    );
  });

  it('computes canonical URLs and noindex classification cleanly across all routes', () => {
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

    for (const route of publicRoutes) {
      expect(isNoIndexRoute(route)).toBe(false);
      expect(getCanonicalUrl(route)).toBe(
        route === '/' ? `${PRODUCTION_ORIGIN}/` : `${PRODUCTION_ORIGIN}${route}`,
      );
    }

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
    }
    expect(isNoIndexRoute('/dashboard/custom-subroute')).toBe(true);
    expect(getCanonicalUrl('/404')).toBeNull();
  });

  it('updates canonical URL and noindex metadata dynamically on navigation and cleans up properly', () => {
    const mock = createMockDocument();

    syncRouteSeoMetadata('/cleaner', mock.doc);
    expect(mock.getCanonical()).toBe(`${PRODUCTION_ORIGIN}/cleaner`);
    expect(mock.getOgUrl()).toBe(`${PRODUCTION_ORIGIN}/cleaner`);
    expect(mock.getRobots()).toBeNull();

    // Navigate to /auth -> must add noindex,nofollow
    syncRouteSeoMetadata('/auth', mock.doc);
    expect(mock.getCanonical()).toBe(`${PRODUCTION_ORIGIN}/auth`);
    expect(mock.getRobots()).toBe('noindex,nofollow');

    // Navigate to /dashboard/billing -> keeps noindex,nofollow
    syncRouteSeoMetadata('/dashboard/billing', mock.doc);
    expect(mock.getCanonical()).toBe(`${PRODUCTION_ORIGIN}/dashboard/billing`);
    expect(mock.getRobots()).toBe('noindex,nofollow');

    // Navigate back to /pricing -> removes noindex, updates canonical without duplicate tags
    syncRouteSeoMetadata('/pricing', mock.doc);
    expect(mock.getCanonical()).toBe(`${PRODUCTION_ORIGIN}/pricing`);
    expect(mock.getCanonicalCount()).toBe(1);
    expect(mock.getOgUrl()).toBe(`${PRODUCTION_ORIGIN}/pricing`);
    expect(mock.getRobots()).toBeNull();

    // Navigate to /404 -> removes canonical & og:url, applies noindex,nofollow
    syncRouteSeoMetadata('/404', mock.doc);
    expect(mock.getCanonical()).toBeNull();
    expect(mock.getOgUrl()).toBeNull();
    expect(mock.getRobots()).toBe('noindex,nofollow');

    // Unmount cleanup removes managed tags
    clearManagedSeoMetadata(mock.doc);
    expect(mock.getCanonical()).toBeNull();
    expect(mock.getOgUrl()).toBeNull();
    expect(mock.getRobots()).toBeNull();
  });

  it('IndexNow key file matches submission helper, stays out of src/ client bundle, and rejects private URLs', () => {
    const resolvedKey = resolveIndexNowKey(PUBLIC_DIR, {});
    expect(resolvedKey).toMatch(/^[a-f0-9]{32}$/);

    // Verify key is served via vercel.json static app rewrite (because filename contains a dot)
    const vercelConfig = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'),
    ) as { rewrites: Array<{ source: string; destination: unknown }> };
    const matched = vercelConfig.rewrites.find((rule) =>
      new RegExp(`^${rule.source}$`).test(`/${resolvedKey}.txt`),
    );
    expect(matched?.destination).toEqual({ service: 'app' });

    // Never expose IndexNow key in client-side src/ files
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

    // Public URLs pass and deduplicate; private/non-prod URLs are blocked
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
