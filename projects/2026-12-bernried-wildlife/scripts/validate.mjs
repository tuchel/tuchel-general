// Content check that runs before every build. Fails the build when a species page would be
// incomplete or when any photo, plate or recording lacks its credit or license.
// Usage: node scripts/validate.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { WEB, DATA, loadSpecies, readJson } from './lib.mjs';

const media = await readJson(path.join(WEB, 'src/data/media.json'), {});
const occ = await readJson(path.join(WEB, 'src/data/occurrence-summary.json'), {});
const places = await readJson(path.join(DATA, 'places.json'), {});
const species = await loadSpecies();

const placesSrc = await fs.readFile(path.join(WEB, 'src/data/places.ts'), 'utf8');
const spotIds = new Set([...placesSrc.matchAll(/\{ id: '([a-z]+)', name:/g)].map((m) => m[1]));
const habitatIds = new Set(['lake', 'reed', 'park', 'forest', 'meadow', 'moor']);
const cuts = await readJson(path.join(WEB, 'src/data/cutouts.json'), {});
const lines = new Map((await fs.readFile(path.join(DATA, 'lines.txt'), 'utf8')).trim().split('\n').map((l) => [l.slice(0, l.indexOf('|')), l.slice(l.indexOf('|') + 1)]));

const OPEN = /^(CC0|CC BY(-NC)?(-SA)?( \d\.\d)?( [a-z]{2})?$|Public domain)/i;
const errors = [];
const warnings = [];
const exists = async (rel) => fs.access(path.join(WEB, 'public', rel)).then(() => true, () => false);
const isMonths = (a) => Array.isArray(a) && a.every((m) => Number.isInteger(m) && m >= 1 && m <= 12);

async function checkCredit(id, what, m) {
  if (!m.author?.trim()) errors.push(`${id}: ${what} has no author`);
  if (!m.licence?.trim()) errors.push(`${id}: ${what} has no license`);
  else if (!OPEN.test(m.licence) || /\bND\b/.test(m.licence)) errors.push(`${id}: ${what} license "${m.licence}" is not an accepted open license`);
  if (!/^https:\/\//.test(m.source ?? '')) errors.push(`${id}: ${what} has no source link`);
}

for (const s of species) {
  const id = s.id;
  const e = (msg) => errors.push(`${id}: ${msg}`);

  // names in both languages
  for (const k of ['en', 'de', 'scientific', 'dePronunciation']) if (!s.names?.[k]?.trim()) e(`names.${k} missing`);
  if (s.names?.scientific && !/^[A-Z][a-z]+ [a-z-]+$/.test(s.names.scientific)) e('scientific name is not a binomial');

  // taxonomy
  for (const k of ['kingdom', 'class', 'order', 'family', 'familyCommon', 'genus']) if (!s.taxonomy?.[k]?.trim()) e(`taxonomy.${k} missing`);
  if (s.taxonomy?.genus && s.names?.scientific && !s.names.scientific.startsWith(s.taxonomy.genus + ' ')) e('genus does not match the scientific name');

  // habitats
  if (!s.habitats?.length) e('no habitats');
  for (const h of s.habitats ?? []) if (!habitatIds.has(h)) e(`unknown habitat "${h}"`);

  // phenology
  const p = s.phenology ?? {};
  if (!isMonths(p.present) || !p.present.length) e('phenology.present missing');
  for (const k of ['peak', 'breeding', 'voice', 'passage']) {
    if (!isMonths(p[k] ?? [])) e(`phenology.${k} is not a list of months`);
    for (const m of p[k] ?? []) if (!(p.present ?? []).includes(m)) e(`phenology.${k} lists month ${m} when the species is absent`);
  }

  // text
  const tier = s.tier ?? 'full';
  if (!['full', 'brief'].includes(tier)) e(`unknown tier "${tier}"`);
  const texts = tier === 'full' ? [['recognise', 80], ['find', 80], ['fact', 60]] : [['note', 80]];
  for (const [k, min] of texts) if ((s.text?.[k] ?? '').trim().length < min) e(`text.${k} missing or too short`);
  if (!s.statusNote?.trim()) e('statusNote missing');
  if (!s.size?.lengthCm) e('size.lengthCm missing');

  // local spots (full entries only)
  if (tier === 'full' && !s.spots?.length) e('no local spots');
  for (const sp of s.spots ?? []) {
    if (!spotIds.has(sp.place)) e(`spot "${sp.place}" is not a known place`);
    if (!(sp.note ?? '').trim()) e(`spot "${sp.place}" has no note`);
  }

  // sources
  if ((s.sources ?? []).length < 2) e('fewer than two sources');
  for (const src of s.sources ?? []) if (!/^https?:\/\//.test(src.url ?? '') || !src.title) e('source without title or link');

  // media
  const m = media[id];
  if (!m) { e('no media entry'); continue; }
  if (!m.photos?.length && !m.plate && !(s.media?.commissioned ?? []).length) e('no image');
  for (const [i, ph] of (m.photos ?? []).entries()) {
    await checkCredit(id, `photo ${i + 1}`, ph);
    for (const w of ph.widths ?? []) if (!(await exists(`${ph.file}-${w}.webp`))) e(`photo file missing: ${ph.file}-${w}.webp`);
  }
  if (m.plate) {
    await checkCredit(id, 'plate', m.plate);
    for (const w of m.plate.widths ?? []) if (!(await exists(`${m.plate.file}-${w}.webp`))) e(`plate file missing: ${m.plate.file}-${w}.webp`);
  }
  if (m.audio) {
    await checkCredit(id, 'recording', m.audio);
    if (!(await exists(m.audio.file))) e(`audio file missing: ${m.audio.file}`);
    if (!(await exists(m.audio.sonogram))) e(`sonogram missing: ${m.audio.sonogram}`);
  } else if (tier === 'full') warnings.push(`${id}: no recording`);
  for (const [i, c] of (s.media?.commissioned ?? []).entries()) {
    if (!c.author?.trim() || !c.licence?.trim()) e(`commissioned plate ${i + 1} lacks author or license`);
  }

  // introduction line and cut-out
  if (!lines.get(id)?.trim()) e('no introduction in data/lines.txt');
  const c = cuts[id];
  if (!c) e('no cut-out in cutouts.json');
  else {
    if (c.credit) await checkCredit(id, 'cut-out', c.credit);
    else if (!m.photos?.[c.photo - 1]) e(`cut-out names photo ${c.photo}, which does not exist`);
    for (const w of [160, 440, 1000]) if (!(await exists(`media/cut/${id}-${w}.webp`))) e(`cut-out file missing: ${id}-${w}.webp`);
  }

  // occurrence snapshot
  if (!occ[id]?.bavaria) e('no occurrence snapshot');
  else if (!(await exists(`data/occ/${id}.json`))) e('occurrence grid file missing');
}

// every place used on the local map has verified coordinates
for (const id of spotIds) {
  const key = id === 'seeshaupt' ? 'stegSeeshaupt' : id;
  const pl = places[key];
  if (!pl || !Number.isFinite(pl.lat) || !Number.isFinite(pl.lon) || !pl.osm) errors.push(`place "${id}" has no verified coordinates`);
}
for (const id of Object.keys(media)) if (!species.some((s) => s.id === id)) warnings.push(`media.json has an entry for unknown species "${id}"`);

for (const id of [...lines.keys(), ...Object.keys(cuts)]) if (!species.some((s) => s.id === id)) errors.push(`lines.txt or cutouts.json has an entry for unknown species "${id}"`);

for (const w of warnings) console.warn('warning:', w);
if (errors.length) {
  console.error(`\nContent check failed with ${errors.length} problem${errors.length === 1 ? '' : 's'}:`);
  for (const er of errors) console.error('  -', er);
  process.exit(1);
}
const count = (k) => species.filter((s) => media[s.id]?.[k] && (!Array.isArray(media[s.id][k]) || media[s.id][k].length)).length;
const nFull = species.filter((s) => (s.tier ?? 'full') === 'full').length;
console.log(`Content check passed: ${species.length} species (${nFull} full, ${species.length - nFull} brief), ${species.reduce((n, s) => n + media[s.id].photos.length, 0)} photos, ${count('plate')} plates, ${count('audio')} recordings.`);
