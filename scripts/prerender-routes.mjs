import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SSR_DIR = path.join(ROOT_DIR, 'dist-ssr');
const SSR_ENTRY = path.join(SSR_DIR, 'entry-server.js');
const TEMPLATE_PATH = path.join(DIST_DIR, 'index.html');

const PUBLIC_ROUTES = [
  '/',
  '/cleaner',
  '/pricing',
  '/developers',
  '/guides/clean-messy-excel-data',
  '/compare/browser-csv-cleaning-tools',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
  '/refund-policy',
];

const NOINDEX_SHELL_ROUTES = [
  '/auth',
  '/dashboard',
  '/dashboard/billing',
  '/dashboard/api-keys',
  '/dashboard/settings',
];

function escapeHtmlAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeHtmlText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function replaceOrInsertMeta(html, attrName, attrValue, content) {
  const escapedAttr = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tagRegex = new RegExp(
    `<meta\\s+[^>]*${attrName}="${escapedAttr}"[^>]*>`,
    'is',
  );

  if (!content) {
    return html.replace(tagRegex, '');
  }

  const nextTag = `<meta ${attrName}="${attrValue}" content="${escapeHtmlAttr(content)}" />`;
  if (tagRegex.test(html)) {
    return html.replace(tagRegex, nextTag);
  }
  return html.replace('</head>', `    ${nextTag}\n  </head>`);
}

function replaceOrInsertCanonical(html, canonicalUrl) {
  const canonicalRegex = /<link\s+[^>]*rel="canonical"[^>]*>/is;
  if (!canonicalUrl) {
    return html.replace(canonicalRegex, '');
  }

  const nextTag = `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`;
  if (canonicalRegex.test(html)) {
    return html.replace(canonicalRegex, nextTag);
  }
  return html.replace('</head>', `    ${nextTag}\n  </head>`);
}

function injectRouteJsonLd(html, scriptId, schemaObject) {
  const escapedId = scriptId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existingRegex = new RegExp(
    `\\s*<script\\s+[^>]*id="${escapedId}"[^>]*>[\\s\\S]*?<\\/script>`,
    'i',
  );
  const cleaned = html.replace(existingRegex, '');
  if (!schemaObject) {
    return cleaned;
  }

  const safeJson = JSON.stringify(schemaObject).replaceAll('<', '\\u003c');
  const tag = `    <script id="${scriptId}" type="application/ld+json">${safeJson}</script>\n`;
  return cleaned.replace('</head>', `${tag}  </head>`);
}

function injectRootHtml(templateHtml, appHtml) {
  const rootMarker = '<div id="root">';
  const startIdx = templateHtml.indexOf(rootMarker);
  if (startIdx === -1) {
    throw new Error('Could not find <div id="root"> in dist/index.html template.');
  }

  const nextScriptIdx = templateHtml.indexOf('<script', startIdx);
  const closeBodyIdx = templateHtml.indexOf('</body>', startIdx);
  const boundaryCandidates = [nextScriptIdx, closeBodyIdx].filter((i) => i !== -1);
  if (boundaryCandidates.length === 0) {
    throw new Error('Could not locate closing boundary after <div id="root"> in dist/index.html.');
  }
  const boundaryIdx = Math.min(...boundaryCandidates);

  const closeDivIdx = templateHtml.lastIndexOf('</div>', boundaryIdx);
  if (closeDivIdx === -1 || closeDivIdx <= startIdx) {
    throw new Error('Could not locate matching </div> for #root in dist/index.html.');
  }

  return `${templateHtml.slice(0, startIdx + rootMarker.length)}${appHtml}${templateHtml.slice(closeDivIdx)}`;
}

function countVisibleWords(htmlSnippet) {
  const withoutTags = htmlSnippet
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .trim();
  if (!withoutTags) return 0;
  return withoutTags.split(/\s+/).filter(Boolean).length;
}

function writeHtmlFile(route, html) {
  let targetPath;
  if (route === '/') {
    targetPath = path.join(DIST_DIR, 'index.html');
  } else if (route === '/404') {
    targetPath = path.join(DIST_DIR, '404.html');
  } else {
    targetPath = path.join(DIST_DIR, route.replace(/^\/+/, ''), 'index.html');
  }
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, html, 'utf8');
  return path.relative(ROOT_DIR, targetPath);
}

async function main() {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error(`Missing built template at ${TEMPLATE_PATH}. Run vite build first.`);
  }
  if (!fs.existsSync(SSR_ENTRY)) {
    throw new Error(`Missing SSR bundle at ${SSR_ENTRY}. Run vite build --ssr first.`);
  }

  const templateHtml = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const ssrModule = await import(pathToFileURL(SSR_ENTRY).href);
  const {
    renderRouteHtml,
    getRouteMetadata,
    getCanonicalUrl,
    buildRouteJsonLd,
    DEFAULT_SOCIAL_IMAGE,
    ROUTE_JSONLD_SCRIPT_ID,
  } = ssrModule;

  const routesToRender = [...PUBLIC_ROUTES, ...NOINDEX_SHELL_ROUTES, '/404'];
  const summary = [];

  for (const route of routesToRender) {
    const meta = getRouteMetadata(route);
    const canonicalUrl = getCanonicalUrl(route);
    const schemaObject = buildRouteJsonLd(route);
    const renderedAppHtml = renderRouteHtml(route);

    let html = templateHtml;
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(meta.title)}</title>`);
    html = replaceOrInsertMeta(html, 'name', 'description', meta.description);
    html = replaceOrInsertMeta(html, 'name', 'robots', meta.robots);
    html = replaceOrInsertCanonical(html, canonicalUrl);

    html = replaceOrInsertMeta(html, 'property', 'og:title', meta.title);
    html = replaceOrInsertMeta(html, 'property', 'og:description', meta.description);
    html = replaceOrInsertMeta(html, 'property', 'og:type', meta.ogType);
    html = replaceOrInsertMeta(html, 'property', 'og:url', canonicalUrl);
    html = replaceOrInsertMeta(html, 'property', 'og:image', DEFAULT_SOCIAL_IMAGE);

    html = replaceOrInsertMeta(html, 'name', 'twitter:card', 'summary_large_image');
    html = replaceOrInsertMeta(html, 'name', 'twitter:title', meta.title);
    html = replaceOrInsertMeta(html, 'name', 'twitter:description', meta.description);
    html = replaceOrInsertMeta(html, 'name', 'twitter:image', DEFAULT_SOCIAL_IMAGE);

    html = injectRouteJsonLd(html, ROUTE_JSONLD_SCRIPT_ID, schemaObject);
    html = injectRootHtml(html, renderedAppHtml);

    const relOut = writeHtmlFile(route, html);
    summary.push({
      route,
      out: relOut,
      words: countVisibleWords(renderedAppHtml),
      robots: meta.robots,
      canonical: canonicalUrl ?? '(none)',
    });
  }

  fs.rmSync(SSR_DIR, { recursive: true, force: true });

  console.log('\nPre-rendered static routes:');
  for (const item of summary) {
    console.log(
      `  ${item.route.padEnd(36)} ${String(item.words).padStart(4)} words  ${item.robots.padEnd(16)}  ${item.canonical}  -> ${item.out}`,
    );
  }
  console.log(`\nTotal pre-rendered files: ${summary.length}\n`);
}

main().catch((err) => {
  console.error('[prerender-routes] Failed:', err);
  process.exit(1);
});
