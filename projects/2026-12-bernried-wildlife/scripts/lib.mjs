// Shared helpers for the build-time snapshot scripts.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WEB = path.join(ROOT, 'web');
export const SPECIES_DIR = path.join(WEB, 'src/content/species');
export const DATA = path.join(ROOT, 'data');
export const CACHE = path.join(ROOT, '.cache');
export const UA = 'wildlife-guide-build/1.0 (static site snapshot script)';

// Dependencies live in web/node_modules.
export const requireWeb = createRequire(path.join(WEB, 'package.json'));
export const YAML = requireWeb('yaml');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const lastHit = new Map();
const GAP = { 'commons.wikimedia.org': 1200, 'upload.wikimedia.org': 1200, 'api.inaturalist.org': 1100, 'en.wikipedia.org': 600, 'nominatim.openstreetmap.org': 1500 };

/** Polite fetch: per-host spacing, retry with backoff on 429/5xx. */
export async function politeFetch(url, opts = {}) {
  const host = new URL(url).host;
  const gap = GAP[host] ?? 150;
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = (lastHit.get(host) ?? 0) + gap - Date.now();
    if (wait > 0) await sleep(wait);
    lastHit.set(host, Date.now());
    let res;
    try {
      res = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers ?? {}) } });
    } catch (err) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      const ra = Number(res.headers.get('retry-after')) || 0;
      await sleep(Math.max(ra * 1000, 2500 * (attempt + 1)));
      continue;
    }
    return res;
  }
  throw new Error(`Gave up on ${url}`);
}

export async function getJson(url) {
  const res = await politeFetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res.json();
}

/** Download to a cache file keyed by name; returns the path. */
export async function download(url, cacheName) {
  const file = path.join(CACHE, cacheName);
  try {
    const st = await fs.stat(file);
    if (st.size > 0) return file;
  } catch {}
  await fs.mkdir(path.dirname(file), { recursive: true });
  const res = await politeFetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

export async function loadSpecies() {
  const files = (await fs.readdir(SPECIES_DIR)).filter((f) => f.endsWith('.yaml')).sort();
  const out = [];
  for (const f of files) {
    const doc = YAML.parse(await fs.readFile(path.join(SPECIES_DIR, f), 'utf8'));
    out.push({ id: f.replace(/\.yaml$/, ''), ...doc });
  }
  return out;
}

export async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
}
export async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 1) + '\n');
}

export const stripHtml = (s = '') => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
