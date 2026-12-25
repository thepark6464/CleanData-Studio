import type { AppRoute } from '../router';

export const PRODUCTION_ORIGIN = 'https://cleandata-studio.vercel.app';
export const DEFAULT_SOCIAL_IMAGE = `${PRODUCTION_ORIGIN}/og-card.svg`;

export interface RouteSeoMetadata {
  title: string;
  description: string;
  robots: 'index,follow' | 'noindex,nofollow';
  ogType: 'website' | 'article';
  breadcrumbLabel: string;
  schemaType: 'WebPage' | 'SoftwareApplication' | 'AboutPage' | 'ContactPage' | 'Article';
}

export const ROUTE_METADATA: Record<AppRoute, RouteSeoMetadata> = {
  '/': {
    title: 'CleanData Studio | Online CSV & Excel Data Cleaning Tool',
    description:
      'Clean messy CSV and Excel files before import. Deduplicate rows, fix ambiguous dates, verify emails and phones locally up to 5 MB or via API.',
    robots: 'index,follow',
    ogType: 'website',
    breadcrumbLabel: 'Home',
    schemaType: 'WebPage',
  },
  '/cleaner': {
    title: 'Online CSV & Excel Data Cleaner Free | CleanData Studio',
    description:
      'Use our browser CSV cleaner and Excel data cleaning tool up to 5 MB with zero upload. Deduplicate rows, highlight bad cells, preview diffs, and export.',
    robots: 'index,follow',
    ogType: 'website',
    breadcrumbLabel: 'Data Cleaner',
    schemaType: 'SoftwareApplication',
  },
  '/pricing': {
    title: 'INR Plans & Pay-As-You-Go Credits | CleanData Studio',
    description:
      'Compare free browser data cleaning with Starter, Pro, Business INR plans and 12-month credit packs at 1 credit per 1,000 server rows processed.',
    robots: 'index,follow',
    ogType: 'website',
    breadcrumbLabel: 'Pricing',
    schemaType: 'WebPage',
  },
  '/developers': {
    title: 'CSV & Excel Cleaning REST API v1 | CleanData Studio',
    description:
      'Automate spreadsheet cleaning with CleanData REST API v1. Upload CSV or XLSX files, pass idempotency keys, and inspect JSON quality reports.',
    robots: 'index,follow',
    ogType: 'article',
    breadcrumbLabel: 'Developers API',
    schemaType: 'WebPage',
  },
  '/guides/clean-messy-excel-data': {
    title: 'How to Clean Messy Excel Data Before Import | CleanData',
    description:
      'Step-by-step Excel data cleaning guide with a downloadable messy CSV sample. Fix duplicates, bad dates, spaces, emails, phones, and formula risks.',
    robots: 'index,follow',
    ogType: 'article',
    breadcrumbLabel: 'Excel Cleaning Guide',
    schemaType: 'Article',
  },
  '/compare/browser-csv-cleaning-tools': {
    title: 'Browser CSV Cleaning Tools Compared | CleanData Studio',
    description:
      'Compare browser-based CSV cleaning workflows across privacy, file size limits, supported formats, reversible diffs, and formula safety using verified facts.',
    robots: 'index,follow',
    ogType: 'article',
    breadcrumbLabel: 'CSV Tools Comparison',
    schemaType: 'Article',
  },
  '/about': {
    title: 'About CleanData Studio | Deterministic Data Cleaning Platform',
    description:
      'Learn how CleanData Studio delivers deterministic browser and FastAPI CSV or Excel cleaning, strict privacy, and zero AI training on uploaded files.',
    robots: 'index,follow',
    ogType: 'website',
    breadcrumbLabel: 'About Us',
    schemaType: 'AboutPage',
  },
  '/contact': {
    title: 'Contact CleanData Studio Support | Billing & Policy Help',
    description:
      'Contact CleanData Studio Support at rayyankhaan@zohomail.in for Dodo Payments billing verification, subscription help, account settings, and policies.',
    robots: 'index,follow',
    ogType: 'website',
    breadcrumbLabel: 'Contact Us',
    schemaType: 'ContactPage',
  },
  '/privacy': {
    title: 'Privacy Policy & Local Processing | CleanData Studio',
    description:
      'Read how CleanData Studio keeps browser files under 5 MB on-device, deletes server uploads after 24 hours, and avoids AI training on files.',
    robots: 'index,follow',
    ogType: 'article',
    breadcrumbLabel: 'Privacy Policy',
    schemaType: 'WebPage',
  },
  '/terms': {
    title: 'Terms & Conditions | CleanData Studio Workbench & API',
    description:
      'Review CleanData Studio Terms & Conditions covering API key security, credit metering, 12-month pack validity, and acceptable dataset usage.',
    robots: 'index,follow',
    ogType: 'article',
    breadcrumbLabel: 'Terms & Conditions',
    schemaType: 'WebPage',
  },
  '/refund-policy': {
    title: 'Refund, Credit & Cancellation Policy | CleanData Studio',
    description:
      'Understand CleanData Studio subscription cancellation, 12-month credit pack refund rules, and automatic credit restoration on failed jobs.',
    robots: 'index,follow',
    ogType: 'article',
    breadcrumbLabel: 'Refund & Cancellation Policy',
    schemaType: 'WebPage',
  },
  '/auth': {
    title: 'Sign In or Create Account | CleanData Studio',
    description:
      'Sign in or create a CleanData Studio account to manage server cleaning jobs, credit packs, subscriptions, and developer API keys.',
    robots: 'noindex,nofollow',
    ogType: 'website',
    breadcrumbLabel: 'Sign In',
    schemaType: 'WebPage',
  },
  '/dashboard': {
    title: 'Workspace Dashboard | CleanData Studio',
    description:
      'Review recent CSV and Excel cleaning jobs, credit wallet balances, and export history inside CleanData Studio.',
    robots: 'noindex,nofollow',
    ogType: 'website',
    breadcrumbLabel: 'Dashboard',
    schemaType: 'WebPage',
  },
  '/dashboard/billing': {
    title: 'Credits, Plans & Billing | CleanData Studio',
    description:
      'Manage CleanData Studio INR subscriptions, one-time credit packs, and Dodo Payments billing verification.',
    robots: 'noindex,nofollow',
    ogType: 'website',
    breadcrumbLabel: 'Billing',
    schemaType: 'WebPage',
  },
  '/dashboard/api-keys': {
    title: 'Developer API Keys | CleanData Studio',
    description:
      'Create, rotate, and revoke CleanData REST API keys and inspect per-minute request usage logs.',
    robots: 'noindex,nofollow',
    ogType: 'website',
    breadcrumbLabel: 'API Keys',
    schemaType: 'WebPage',
  },
  '/dashboard/settings': {
    title: 'Account Settings & Preferences | CleanData Studio',
    description:
      'Update CleanData Studio default cleaning preferences, formula protection settings, or submit an account deletion request.',
    robots: 'noindex,nofollow',
    ogType: 'website',
    breadcrumbLabel: 'Settings',
    schemaType: 'WebPage',
  },
  '/404': {
    title: 'Page Not Found (404) | CleanData Studio',
    description:
      'The requested CleanData Studio page could not be found. Return to the homepage or open the browser spreadsheet cleaner.',
    robots: 'noindex,nofollow',
    ogType: 'website',
    breadcrumbLabel: 'Not Found',
    schemaType: 'WebPage',
  },
};

const NOINDEX_EXACT_ROUTES = new Set<AppRoute>([
  '/auth',
  '/dashboard',
  '/dashboard/billing',
  '/dashboard/api-keys',
  '/dashboard/settings',
  '/404',
]);

export const ROUTE_JSONLD_SCRIPT_ID = 'cleandata-route-jsonld';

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

export function getRouteMetadata(route: AppRoute): RouteSeoMetadata {
  return ROUTE_METADATA[route] ?? ROUTE_METADATA['/404'];
}

export function buildRouteJsonLd(route: AppRoute): Record<string, unknown> | null {
  if (isNoIndexRoute(route)) {
    return null;
  }

  const meta = getRouteMetadata(route);
  const canonicalUrl = getCanonicalUrl(route) ?? `${PRODUCTION_ORIGIN}/`;
  const breadcrumbItems = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Home',
      item: `${PRODUCTION_ORIGIN}/`,
    },
  ];

  if (route !== '/') {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: meta.breadcrumbLabel,
      item: canonicalUrl,
    });
  }

  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: breadcrumbItems,
    },
    {
      '@type': meta.schemaType === 'SoftwareApplication' ? 'WebPage' : meta.schemaType,
      '@id': `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: meta.title,
      description: meta.description,
      isPartOf: {
        '@id': `${PRODUCTION_ORIGIN}/#website`,
      },
      breadcrumb: {
        '@id': `${canonicalUrl}#breadcrumb`,
      },
      inLanguage: 'en',
    },
  ];

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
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

function setOrRemoveRouteJsonLd(
  head: HTMLHeadElement,
  schemaObject: Record<string, unknown> | null,
): void {
  const existing = Array.from(head.querySelectorAll(`script#${ROUTE_JSONLD_SCRIPT_ID}`));
  if (!schemaObject) {
    for (const el of existing) {
      el.remove();
    }
    return;
  }

  let scriptEl = existing[0] as HTMLScriptElement | undefined;
  for (let i = 1; i < existing.length; i += 1) {
    existing[i].remove();
  }
  if (!scriptEl) {
    scriptEl = head.ownerDocument.createElement('script');
    scriptEl.setAttribute('id', ROUTE_JSONLD_SCRIPT_ID);
    scriptEl.setAttribute('type', 'application/ld+json');
    head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify(schemaObject);
}

/**
 * Synchronizes route-specific document title, meta description, OpenGraph/Twitter tags,
 * canonical URL, robots directives, and route BreadcrumbList/WebPage JSON-LD schema.
 */
export function syncRouteSeoMetadata(
  route: AppRoute,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
): void {
  if (!doc?.head) return;
  const head = doc.head;
  const meta = getRouteMetadata(route);
  const canonicalUrl = getCanonicalUrl(route);

  doc.title = meta.title;
  setOrRemoveCanonicalLink(head, canonicalUrl);
  setOrRemoveMeta(head, 'name', 'description', meta.description);
  setOrRemoveMeta(head, 'name', 'robots', meta.robots);

  setOrRemoveMeta(head, 'property', 'og:title', meta.title);
  setOrRemoveMeta(head, 'property', 'og:description', meta.description);
  setOrRemoveMeta(head, 'property', 'og:type', meta.ogType);
  setOrRemoveMeta(head, 'property', 'og:url', canonicalUrl);
  setOrRemoveMeta(head, 'property', 'og:image', DEFAULT_SOCIAL_IMAGE);

  setOrRemoveMeta(head, 'name', 'twitter:card', 'summary_large_image');
  setOrRemoveMeta(head, 'name', 'twitter:title', meta.title);
  setOrRemoveMeta(head, 'name', 'twitter:description', meta.description);
  setOrRemoveMeta(head, 'name', 'twitter:image', DEFAULT_SOCIAL_IMAGE);

  setOrRemoveRouteJsonLd(head, buildRouteJsonLd(route));
}

export function clearManagedSeoMetadata(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
): void {
  if (!doc?.head) return;
  setOrRemoveCanonicalLink(doc.head, null);
  setOrRemoveMeta(doc.head, 'property', 'og:url', null);
  setOrRemoveMeta(doc.head, 'name', 'robots', null);
  setOrRemoveRouteJsonLd(doc.head, null);
}
