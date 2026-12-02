import type { AppRoute } from '../router';

export const PRODUCTION_ORIGIN = 'https://cleandata-studio.vercel.app';

const NOINDEX_EXACT_ROUTES = new Set<AppRoute>([
  '/auth',
  '/dashboard',
  '/dashboard/billing',
  '/dashboard/api-keys',
  '/dashboard/settings',
  '/404',
]);

export function isNoIndexRoute(route: AppRoute | string): boolean {
  if (NOINDEX_EXACT_ROUTES.has(route as AppRoute)) {
    return true;
  }
  return route === '/auth' || route.startsWith('/dashboard/') || route === '/dashboard';
}

export function getCanonicalUrl(route: AppRoute): string | null {
  if (route === '/404') {
    return null;
  }
  return route === '/' ? `${PRODUCTION_ORIGIN}/` : `${PRODUCTION_ORIGIN}${route}`;
}

function setOrRemoveCanonicalLink(head: HTMLHeadElement, href: string | null): void {
  const existingLinks = Array.from(head.querySelectorAll('link[rel="canonical"]'));
  if (!href) {
    for (const el of existingLinks) {
      el.remove();
    }
    return;
  }

  let canonicalEl = existingLinks[0] as HTMLLinkElement | undefined;
  for (let i = 1; i < existingLinks.length; i += 1) {
    existingLinks[i].remove();
  }
  if (!canonicalEl) {
    canonicalEl = head.ownerDocument.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', href);
}

function setOrRemoveMeta(
  head: HTMLHeadElement,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string | null,
): void {
  const selector = `meta[${attrName}="${attrValue}"]`;
  const existing = Array.from(head.querySelectorAll(selector));
  if (!content) {
    for (const el of existing) {
      el.remove();
    }
    return;
  }

  let metaEl = existing[0] as HTMLMetaElement | undefined;
  for (let i = 1; i < existing.length; i += 1) {
    existing[i].remove();
  }
  if (!metaEl) {
    metaEl = head.ownerDocument.createElement('meta');
    metaEl.setAttribute(attrName, attrValue);
    head.appendChild(metaEl);
  }
  metaEl.setAttribute('content', content);
}

/**
 * Updates route-level technical SEO metadata (`link[rel="canonical"]`,
 * `meta[property="og:url"]`, and `meta[name="robots"]`) without altering
 * titles, descriptions, or page copy.
 */
export function syncRouteSeoMetadata(
  route: AppRoute,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
): void {
  if (!doc?.head) return;
  const head = doc.head;

  const canonicalUrl = getCanonicalUrl(route);
  setOrRemoveCanonicalLink(head, canonicalUrl);
  setOrRemoveMeta(head, 'property', 'og:url', canonicalUrl);

  if (isNoIndexRoute(route)) {
    setOrRemoveMeta(head, 'name', 'robots', 'noindex,nofollow');
  } else {
    setOrRemoveMeta(head, 'name', 'robots', null);
  }
}

export function clearManagedSeoMetadata(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
): void {
  if (!doc?.head) return;
  setOrRemoveCanonicalLink(doc.head, null);
  setOrRemoveMeta(doc.head, 'property', 'og:url', null);
  setOrRemoveMeta(doc.head, 'name', 'robots', null);
}
