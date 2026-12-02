#!/usr/bin/env node
/**
 * Manual IndexNow submission utility for CleanData Studio.
 *
 * Usage:
 *   node scripts/indexnow-submit.mjs --dry-run
 *   node scripts/indexnow-submit.mjs
 *   node scripts/indexnow-submit.mjs --url /cleaner --url /pricing
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const SITEMAP_PATH = path.join(PUBLIC_DIR, 'sitemap.xml');

export const PRODUCTION_HOST = 'cleandata-studio.vercel.app';
export const PRODUCTION_ORIGIN = `https://${PRODUCTION_HOST}`;
export const DEFAULT_INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

const DISALLOWED_PATH_PREFIXES = [
  '/auth',
  '/dashboard',
  '/api',
  '/404',
  '/login',
  '/signin',
  '/signup',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/settings',
  '/billing',
  '/api-keys',
];

export function isAllowedPublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl, PRODUCTION_ORIGIN);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.host !== PRODUCTION_HOST) {
    return false;
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, '') || '/';
  return !DISALLOWED_PATH_PREFIXES.some(
    (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`),
  );
}

export function normalizePublicUrl(input) {
  const parsed = new URL(input, PRODUCTION_ORIGIN);
  parsed.search = '';
  parsed.hash = '';
  const pathname = parsed.pathname === '/' ? '/' : parsed.pathname.replace(/\/+$/, '');
  return `${PRODUCTION_ORIGIN}${pathname}`;
}

export function extractUrlsFromSitemap(xmlContent) {
  const urls = [];
  const locRegex = /<loc>\s*([^<\s]+)\s*<\/loc>/g;
  let match;
  while ((match = locRegex.exec(xmlContent)) !== null) {
    urls.push(match[1].trim());
  }
  return urls;
}

export function resolveIndexNowKey(publicDir = PUBLIC_DIR, env = process.env) {
  const envKey = env.INDEXNOW_KEY?.trim();
  const candidates = fs
    .readdirSync(publicDir)
    .filter((name) => /^[a-f0-9]{8,128}\.txt$/i.test(name));

  if (envKey) {
    if (!/^[a-zA-Z0-9-]{8,128}$/.test(envKey)) {
      throw new Error('INDEXNOW_KEY must be 8-128 alphanumeric or hyphen characters.');
    }
    const expectedFile = path.join(publicDir, `${envKey}.txt`);
    if (!fs.existsSync(expectedFile)) {
      throw new Error(
        `Matching verification file public/${envKey}.txt was not found for INDEXNOW_KEY.`,
      );
    }
    const fileContent = fs.readFileSync(expectedFile, 'utf8').trim();
    if (fileContent !== envKey) {
      throw new Error(`Contents of public/${envKey}.txt do not match INDEXNOW_KEY.`);
    }
    return envKey;
  }

  if (candidates.length !== 1) {
    throw new Error(
      candidates.length === 0
        ? 'No IndexNow key verification .txt file found in public/. Set INDEXNOW_KEY and create public/<key>.txt.'
        : 'Multiple IndexNow .txt key files found in public/. Set INDEXNOW_KEY explicitly.',
    );
  }

  const keyFile = candidates[0];
  const keyFromName = keyFile.replace(/\.txt$/i, '');
  const fileContent = fs.readFileSync(path.join(publicDir, keyFile), 'utf8').trim();
  if (fileContent !== keyFromName) {
    throw new Error(`Contents of public/${keyFile} do not match its filename.`);
  }
  return keyFromName;
}

export function buildIndexNowPayload({ key, urls, host = PRODUCTION_HOST }) {
  const filtered = [];
  const seen = new Set();

  for (const raw of urls) {
    const normalized = normalizePublicUrl(raw);
    if (!isAllowedPublicUrl(normalized)) {
      throw new Error(`Refusing to submit private or non-production URL: ${raw}`);
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      filtered.push(normalized);
    }
  }

  if (filtered.length === 0) {
    throw new Error('No valid public URLs supplied for IndexNow submission.');
  }

  return {
    host,
    key,
    keyLocation: `https://${host}/${key}.txt`,
    urlList: filtered,
  };
}

function parseCliArgs(argv) {
  let dryRun = false;
  const customUrls = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--url') {
      const next = argv[i + 1];
      if (!next) throw new Error('--url requires a path or URL argument.');
      customUrls.push(next);
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      return { help: true, dryRun: false, customUrls: [] };
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { help: false, dryRun, customUrls };
}

async function main() {
  const { help, dryRun, customUrls } = parseCliArgs(process.argv.slice(2));
  if (help) {
    console.log(
      [
        'CleanData Studio IndexNow Submission Utility',
        '',
        'Usage:',
        '  node scripts/indexnow-submit.mjs [--dry-run] [--url /path ...]',
        '',
        'Environment variables:',
        '  INDEXNOW_KEY       Optional key override (must match public/<key>.txt)',
        `  INDEXNOW_ENDPOINT  Optional endpoint (default: ${DEFAULT_INDEXNOW_ENDPOINT})`,
      ].join('\n'),
    );
    return;
  }

  const key = resolveIndexNowKey(PUBLIC_DIR, process.env);
  const endpoint = process.env.INDEXNOW_ENDPOINT?.trim() || DEFAULT_INDEXNOW_ENDPOINT;
  const candidateUrls =
    customUrls.length > 0
      ? customUrls
      : extractUrlsFromSitemap(fs.readFileSync(SITEMAP_PATH, 'utf8'));

  const payload = buildIndexNowPayload({ key, urls: candidateUrls });

  if (dryRun) {
    console.log('[dry-run] IndexNow endpoint:', endpoint);
    console.log(
      JSON.stringify(
        {
          ...payload,
          key: `${payload.key.slice(0, 6)}...`,
          keyLocation: `https://${payload.host}/<key>.txt`,
        },
        null,
        2,
      ),
    );
    return;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  const bodyText = await res.text();
  if (!res.ok) {
    throw new Error(`IndexNow submission failed with HTTP ${res.status}: ${bodyText}`);
  }

  console.log(
    `Submitted ${payload.urlList.length} public URL(s) to IndexNow (HTTP ${res.status}).`,
  );
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
