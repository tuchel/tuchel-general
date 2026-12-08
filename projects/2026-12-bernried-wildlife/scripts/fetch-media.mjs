// Build-time media snapshot. Usage: node scripts/fetch-media.mjs [photos|plates|audio|all] [speciesId]
//   photos : iNaturalist research-grade observations from Europe with open licences
//   plates : historical plates pinned in data/media-hints.json (Wikimedia Commons)
//   audio  : recordings pinned in data/media-hints.json (Wikimedia Commons); xeno-canto is
//            preferred when XENO_CANTO_KEY is set; iNaturalist sounds are the fallback
// Everything is resized/trimmed and written under web/public/media, and described in
// web/src/data/media.json with author, licence and source URL.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { WEB, DATA, CACHE, loadSpecies, getJson, download, readJson, writeJson, stripHtml, requireWeb } from './lib.mjs';

const sharp = requireWeb('sharp');
const stage = process.argv[2] ?? 'all';
const only = process.argv[3];
const MEDIA = path.join(WEB, 'public/media');
const manifestFile = path.join(WEB, 'src/data/media.json');
const manifest = await readJson(manifestFile, {});
const hints = await readJson(path.join(DATA, 'media-hints.json'), {});

const LICENCES = {
  cc0: ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  'cc-by': ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  'cc-by-nc': ['CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/'],
  'cc-by-sa': ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  'cc-by-nc-sa': ['CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/'],
};
const INAT_OK = Object.keys(LICENCES).join(',');
const PHOTO_WIDTHS = [1400, 700, 350];

async function variants(srcFile, outBase, widths, quality = 74) {
  await fs.mkdir(path.dirname(outBase), { recursive: true });
  const img = sharp(srcFile).rotate();
  const meta = await img.metadata();
  const long = Math.max(meta.width, meta.height);
  const made = [];
  let w = 0, h = 0;
  for (const target of widths) {
    if (made.length && target > long * 1.15) continue;
    const info = await img.clone().resize({ width: target, height: target, fit: 'inside', withoutEnlargement: true }).webp({ quality, effort: 5 }).toFile(`${outBase}-${target}.webp`);
    made.push(target);
    if (!w) { w = info.width; h = info.height; }
  }
  return { widths: made.sort((a, b) => a - b), width: w, height: h };
}

// ---------------------------------------------------------------- photos
async function photos(sp) {
  const h = hints[sp.id] ?? {};
  // `photoTaxon` borrows photographs from a close relative when iNaturalist has none of the species itself.
  const name = h.photoTaxon ?? sp.names.scientific;
  const taxa = await getJson(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(name)}&rank=species&per_page=5`);
  let hit = taxa.results.find((t) => t.name === name);
  if (!hit) { // the plain search ranks some names poorly (Glis glis returns plants); autocomplete matches names exactly
    const ac = await getJson(`https://api.inaturalist.org/v1/taxa/autocomplete?q=${encodeURIComponent(name)}&per_page=10`);
    hit = ac.results.find((t) => t.name === name);
  }
  if (!hit) throw new Error(`no iNaturalist taxon named ${name} for ${sp.id}`);
  // The taxon's curated photos are chosen by the community as representative portraits.
  const taxon = (await getJson(`https://api.inaturalist.org/v1/taxa/${hit.id}`)).results[0];
  const cands = (taxon.taxon_photos ?? []).map((tp) => tp.photo)
    .filter((p) => LICENCES[p.license_code] && /inaturalist-open-data/.test(p.url ?? '') && p.original_dimensions);
  const skip = new Set(h.skipPhotos ?? []);
  const pinned = (h.photos ?? []).map((id) => cands.find((p) => p.id === id)).filter(Boolean);
  const want = (sp.tier ?? 'full') === 'full' ? 3 : 1;
  const picked = [...pinned].slice(0, want);
  const fill = (list) => {
    for (const p of list) {
      if (picked.length >= want) break;
      if (picked.some((q) => q.id === p.id) || skip.has(p.id)) continue;
      const { width, height } = p.original_dimensions;
      if (Math.min(width, height) < 600) continue;
      if (picked.length === 0 && !(width / height >= 1.15 && width / height <= 1.9)) continue; // lead photo is landscape
      picked.push(p);
    }
  };
  fill(cands);
  if (picked.length < want) { // thin curation: top up with well-liked research-grade observations from Europe
    const obs = await getJson(`https://api.inaturalist.org/v1/observations?taxon_id=${hit.id}&photo_license=${INAT_OK}&quality_grade=research&photos=true&captive=false&place_id=97391&order_by=votes&per_page=40`);
    fill(obs.results.map((o) => o.photos[0]).filter((p) => p && LICENCES[p.license_code] && p.original_dimensions));
  }
  const out = [];
  for (const [i, ph] of picked.entries()) {
    const ext = ph.url.split('.').pop().split('?')[0];
    const orig = await download(ph.url.replace(/\/(square|medium|small|large)\./, '/original.'), `inat/${ph.id}.${ext}`);
    const v = await variants(orig, path.join(MEDIA, 'photos', `${sp.id}-${i + 1}`), PHOTO_WIDTHS);
    const [licence, licenceUrl] = LICENCES[ph.license_code];
    const author = (ph.attribution ?? '').replace(/^\(c\)\s*/i, '').replace(/,?\s*(some|no) rights reserved.*$/i, '').replace(/,?\s*all rights reserved.*$/i, '').trim() || 'iNaturalist contributor';
    out.push({ file: `media/photos/${sp.id}-${i + 1}`, ...v, author, licence, licenceUrl, source: `https://www.inaturalist.org/photos/${ph.id}`, sourceName: 'iNaturalist', inatPhotoId: ph.id });
  }
  return out;
}

// ---------------------------------------------------------------- commons
async function commonsInfo(title) {
  const d = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600`);
  const page = Object.values(d.query.pages)[0];
  const ii = page.imageinfo?.[0];
  if (!ii) throw new Error(`Commons file missing: ${title}`);
  const em = ii.extmetadata ?? {};
  return {
    title: page.title, url: ii.url, thumb: ii.thumburl, mime: ii.mime, width: ii.width, height: ii.height,
    licence: stripHtml(em.LicenseShortName?.value), licenceUrl: em.LicenseUrl?.value, artist: stripHtml(em.Artist?.value), credit: stripHtml(em.Credit?.value),
    description: stripHtml(em.ImageDescription?.value), date: stripHtml(em.DateTimeOriginal?.value),
    page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
  };
}
const okLicence = (l) => /^(cc0|cc by|cc-by|public domain|pd|no restrictions)/i.test(l ?? '') && !/\bND\b/i.test(l ?? '');

async function plate(sp) {
  const h = hints[sp.id]?.plate;
  if (!h) return null;
  const spec = typeof h === 'string' ? { file: h } : h;
  const info = await commonsInfo(spec.file);
  if (!okLicence(info.licence)) throw new Error(`plate licence not open: ${info.title} (${info.licence})`);
  const ext = info.url.split('.').pop().toLowerCase();
  // Commons serves a JPEG rendition at the requested width; avoids pulling multi-hundred-MB scans.
  const src = info.width > 2400 && info.thumb ? info.thumb : info.url; // the API returns a rendition at a permitted width
  const orig = await download(src, `plates/${sp.id}.${/tif/.test(ext) ? 'jpg' : ext}`);
  let input = orig;
  if (spec.crop) { // fractions of the image: [left, top, width, height]
    const m = await sharp(orig).metadata(); const [l, t, w, hh] = spec.crop;
    input = path.join(CACHE, `plates/${sp.id}-crop.png`);
    await sharp(orig).extract({ left: Math.round(l * m.width), top: Math.round(t * m.height), width: Math.round(w * m.width), height: Math.round(hh * m.height) }).toFile(input);
  }
  const v = await variants(input, path.join(MEDIA, 'plates', sp.id), [1200, 600], 76);
  return {
    file: `media/plates/${sp.id}`, ...v,
    author: spec.author ?? info.artist, work: spec.work, year: spec.year,
    licence: spec.licence ?? info.licence, licenceUrl: info.licenceUrl || undefined,
    source: info.page, sourceName: 'Wikimedia Commons', cropped: Boolean(spec.crop) || undefined,
  };
}

// ---------------------------------------------------------------- audio
const SR = 32000, CLIP = 18;
function decode(file, maxSeconds = 150) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-t', String(maxSeconds), '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
}
function bestWindow(pcm, seconds) {
  const n = Math.min(pcm.length, seconds * SR); const hop = SR / 2;
  if (pcm.length <= n) return 0;
  // Score = energy above 1 kHz proxy (first difference emphasises bird band over wind rumble).
  const e = []; for (let i = 0; i + hop <= pcm.length; i += hop) { let s = 0; for (let j = i + 1; j < i + hop; j++) { const d = pcm[j] - pcm[j - 1]; s += d * d; } e.push(s); }
  const win = Math.round(n / hop); let best = 0, bestScore = -1, sum = 0;
  for (let i = 0; i < e.length; i++) { sum += e[i]; if (i >= win) sum -= e[i - win]; if (i >= win - 1 && sum > bestScore) { bestScore = sum; best = i - win + 1; } }
  return (best * hop) / SR;
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2; const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
async function sonogram(pcm, outFile) {
  const N = 1024, COLS = 1400, MAXHZ = 11000, bins = Math.round((MAXHZ / (SR / 2)) * (N / 2)), ROWS = 220;
  const hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const mag = new Float32Array(COLS * bins); const re = new Float64Array(N), im = new Float64Array(N);
  const step = (pcm.length - N) / (COLS - 1);
  for (let c = 0; c < COLS; c++) {
    const o = Math.max(0, Math.floor(c * step));
    for (let i = 0; i < N; i++) { re[i] = (pcm[o + i] ?? 0) * hann[i]; im[i] = 0; }
    fft(re, im);
    for (let b = 0; b < bins; b++) mag[c * bins + b] = 10 * Math.log10(re[b] * re[b] + im[b] * im[b] + 1e-12);
  }
  // Per-frequency noise floor (median over time) so steady hiss and rumble drop out.
  const floor = new Float32Array(bins);
  for (let b = 0; b < bins; b++) { const col = []; for (let c = 0; c < COLS; c += 4) col.push(mag[c * bins + b]); col.sort((x, y) => x - y); floor[b] = col[Math.floor(col.length * 0.5)]; }
  // Broadband noise that comes and goes (wind, a passing car) lifts whole columns. Its level is the low end of the
  // column medians over about three seconds, so a harsh call, which is brief, stays and a noisy stretch drops out.
  const colMed = new Float32Array(COLS);
  for (let c = 0; c < COLS; c++) { const col = []; for (let b = 4; b < bins; b += 2) col.push(mag[c * bins + b] - floor[b]); col.sort((x, y) => x - y); colMed[c] = col[col.length >> 1]; }
  const W = Math.round((1.5 * COLS * SR) / pcm.length);
  for (let c = 0; c < COLS; c++) { const win = Array.from(colMed.subarray(Math.max(0, c - W), Math.min(COLS, c + W + 1))).sort((x, y) => x - y); const off = Math.max(0, win[Math.floor(win.length * 0.2)]); for (let b = 0; b < bins; b++) mag[c * bins + b] -= off; }
  // Level above the floor, averaged over a 3 x 3 neighbourhood so single-cell speckle drops out and calls keep their shape.
  const lev = new Float32Array(COLS * bins);
  for (let c = 0; c < COLS; c++) for (let b = 4; b < bins; b++) {
    let s = 0, n = 0;
    for (let dc = -1; dc <= 1; dc++) for (let db = -1; db <= 1; db++) { const cc = c + dc, bb = b + db; if (cc < 0 || cc >= COLS || bb < 4 || bb >= bins) continue; s += mag[cc * bins + bb] - floor[bb]; n++; }
    lev[c * bins + b] = s / n;
  }
  // Scale to the loudest 0.3 % of cells, not the single loudest, so one click does not leave the whole call faint.
  const sorted = Float32Array.from(lev).sort(); const top = Math.min(Math.max(sorted[Math.floor(sorted.length * 0.997)], 16), 60);
  const thr = Math.max(7, top * 0.3);
  const px = Buffer.alloc(COLS * ROWS * 4);
  for (let y = 0; y < ROWS; y++) {
    const fb = ((ROWS - 1 - y) / (ROWS - 1)) * (bins - 1); const b0 = Math.floor(fb), b1 = Math.min(b0 + 1, bins - 1), t = fb - b0;
    for (let c = 0; c < COLS; c++) {
      let a = ((lev[c * bins + b0] * (1 - t) + lev[c * bins + b1] * t) - thr) / (top - thr); a = Math.max(0, Math.min(1, a)); a = Math.pow(a, 0.6);
      if (b0 < 4) a = 0;
      const i = (y * COLS + c) * 4; px[i] = 43; px[i + 1] = 36; px[i + 2] = 28; px[i + 3] = Math.round(a * 255);
    }
  }
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await sharp(px, { raw: { width: COLS, height: ROWS, channels: 4 } }).webp({ quality: 70, alphaQuality: 80, effort: 5 }).toFile(outFile);
}

async function xenoCanto(sp) {
  const key = process.env.XENO_CANTO_KEY; if (!key) return null;
  const [gen, epi] = sp.names.scientific.split(' ');
  const d = await getJson(`https://xeno-canto.org/api/3/recordings?query=${encodeURIComponent(`gen:${gen} sp:${epi} q:A cnt:germany`)}&key=${key}`);
  const r = (d.recordings ?? []).find((x) => /creativecommons\.org\/licenses\/by(-nc)?(-sa)?\//.test(x.lic));
  if (!r) return null;
  const lic = r.lic.match(/licenses\/([a-z-]+)\/([\d.]+)/);
  return { url: r.file, ext: 'mp3', author: r.rec, licence: `CC ${lic[1].toUpperCase()} ${lic[2]}`, licenceUrl: `https:${r.lic}`.replace('https:https:', 'https:'), source: `https://xeno-canto.org/${r.id}`, sourceName: 'xeno-canto', kind: r.type };
}
async function commonsAudio(sp) {
  const h = hints[sp.id]?.audio; if (!h) return null;
  const spec = typeof h === 'string' ? { file: h } : h;
  if (!spec.file) return null;
  const info = await commonsInfo(spec.file);
  if (!okLicence(info.licence)) throw new Error(`audio licence not open: ${info.title} (${info.licence})`);
  const xc = info.title.match(/XC ?(\d{4,})/i);
  return { url: info.url, ext: info.url.split('.').pop().toLowerCase(), author: spec.author ?? info.artist, licence: info.licence, licenceUrl: info.licenceUrl || undefined, source: info.page, sourceName: 'Wikimedia Commons', xenoCanto: xc ? `https://xeno-canto.org/${xc[1]}` : undefined, start: spec.start, kind: spec.kind };
}
async function inatAudio(sp) {
  const h = hints[sp.id]?.audio ?? {};
  if (h === false || h.none) return null;
  let o;
  if (h.inatObservation) o = (await getJson(`https://api.inaturalist.org/v1/observations/${h.inatObservation}`)).results[0];
  else { // best-liked research-grade observation from Europe that carries an openly licensed sound
    const res = await getJson(`https://api.inaturalist.org/v1/observations?taxon_name=${encodeURIComponent(sp.names.scientific)}&sounds=true&sound_license=${INAT_OK}&quality_grade=research&place_id=97391&order_by=votes&per_page=10`);
    o = res.results.find((x) => x.sounds?.some((s) => LICENCES[s.license_code] && s.file_url));
  }
  if (!o) return null;
  const s = o.sounds.find((x) => LICENCES[x.license_code] && x.file_url);
  if (!s) throw new Error(`no open-licence sound on observation ${o.id}`);
  const [licence, licenceUrl] = LICENCES[s.license_code];
  return { url: s.file_url, ext: s.file_url.split('.').pop().split('?')[0], author: o.user.name?.trim() || o.user.login, licence, licenceUrl, source: `https://www.inaturalist.org/observations/${o.id}`, sourceName: 'iNaturalist', start: h.start, kind: h.kind };
}
async function audio(sp) {
  const a = (await xenoCanto(sp)) ?? (await commonsAudio(sp)) ?? (await inatAudio(sp));
  if (!a) return null;
  const orig = await download(a.url, `audio/${sp.id}-${Buffer.from(a.url).toString('base64url').slice(-12)}.${a.ext}`);
  const full = decode(orig);
  const start = a.start ?? bestWindow(full, CLIP);
  const dur = Math.min(CLIP, full.length / SR - start);
  const out = path.join(MEDIA, 'audio', `${sp.id}.mp3`);
  await fs.mkdir(path.dirname(out), { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(start), '-t', String(dur), '-i', orig, '-ac', '1', '-ar', String(SR),
    '-af', `highpass=f=180,loudnorm=I=-18:TP=-1.5:LRA=11,afade=t=in:d=0.25,afade=t=out:st=${(dur - 0.5).toFixed(2)}:d=0.5`, '-c:a', 'libmp3lame', '-b:a', '72k', '-map_metadata', '-1', out]);
  const clip = decode(out);
  await sonogram(clip, path.join(MEDIA, 'sono', `${sp.id}.webp`));
  return {
    file: `media/audio/${sp.id}.mp3`, sonogram: `media/sono/${sp.id}.webp`, duration: Number((clip.length / SR).toFixed(2)), maxHz: 11000,
    author: a.author, licence: a.licence, licenceUrl: a.licenceUrl, source: a.source, sourceName: a.sourceName, xenoCanto: a.xenoCanto, kind: a.kind, excerpt: true,
  };
}

// ---------------------------------------------------------------- run
for (const sp of await loadSpecies()) {
  if (only && sp.id !== only) continue;
  const m = (manifest[sp.id] ??= { photos: [], plate: null, audio: null });
  try {
    if ((stage === 'photos' || stage === 'all') && (only || !m.photos.length)) m.photos = await photos(sp);
    const full = (sp.tier ?? 'full') === 'full'; // brief entries carry one photograph only
    if (full && (stage === 'plates' || stage === 'all') && (only || !m.plate)) m.plate = await plate(sp);
    if (full && (stage === 'audio' || stage === 'all') && (only || !m.audio)) m.audio = await audio(sp);
    if (stage === 'sono' && m.audio) await sonogram(decode(path.join(MEDIA, 'audio', `${sp.id}.mp3`)), path.join(MEDIA, 'sono', `${sp.id}.webp`)); // redraw from the stored clip, no download
  } catch (err) { console.error('FAILED', sp.id, err.message); }
  await writeJson(manifestFile, manifest);
  console.log(sp.id.padEnd(28), 'photos', m.photos.length, '| plate', m.plate ? 'yes' : '-', '| audio', m.audio ? `${m.audio.duration}s` : '-');
}
const known = new Set((await loadSpecies()).map((s) => s.id));
for (const id of Object.keys(manifest)) if (!known.has(id)) delete manifest[id];
await writeJson(manifestFile, manifest);
