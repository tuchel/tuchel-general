// Exploration helper: lists candidate historical plates and recordings on Wikimedia Commons
// for each species, so that a person can pin the best ones in data/media-hints.json.
// Output: .cache/candidates.json (not committed).
import path from 'node:path';
import { CACHE, loadSpecies, getJson, readJson, writeJson, stripHtml } from './lib.mjs';

const API = 'https://commons.wikimedia.org/w/api.php';
async function search(q, limit = 12) {
  const url = `${API}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=${limit}&gsrsearch=${encodeURIComponent(q)}` +
    '&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=400&iiextmetadatafilter=LicenseShortName|Artist|Credit|ImageDescription|DateTimeOriginal';
  const d = await getJson(url);
  return Object.values(d.query?.pages ?? {}).sort((a, b) => a.index - b.index).map((p) => {
    const ii = p.imageinfo?.[0] ?? {}; const em = ii.extmetadata ?? {};
    return { title: p.title, mime: ii.mime, width: ii.width, height: ii.height, size: ii.size, duration: ii.duration, url: ii.url, thumb: ii.thumburl,
      licence: em.LicenseShortName?.value, artist: stripHtml(em.Artist?.value), credit: stripHtml(em.Credit?.value).slice(0, 160), description: stripHtml(em.ImageDescription?.value).slice(0, 200), date: stripHtml(em.DateTimeOriginal?.value) };
  });
}

const file = path.join(CACHE, 'candidates.json');
const out = await readJson(file, {});
const only = process.argv[2];
for (const sp of await loadSpecies()) {
  if (only && sp.id !== only) continue;
  if (out[sp.id] && !only) continue;
  const sci = sp.names.scientific; const [genus, epithet] = sci.split(' ');
  const plates = new Map();
  for (const q of [`${sci} Naumann filetype:bitmap`, `Naumann ${sp.names.de} filetype:bitmap`, `"${sci}" (Gould OR Keulemans OR Nederlandsche OR Lilljeford OR Larsson OR Meyer) filetype:bitmap`, ...(sp.plateSearch ?? [])]) {
    for (const c of await search(q)) {
      if (!/image\/(jpeg|png|tiff)/.test(c.mime ?? '') || (c.width ?? 0) < 700) continue;
      let score = 0; const t = c.title.toLowerCase();
      if (/naumann/.test(t)) score += 5;
      if (/gould|keulemans|nederlandsche|von wright|larsson|meyer/.test(t + ' ' + (c.artist ?? '').toLowerCase())) score += 3;
      if (t.includes(epithet.toLowerCase())) score += 3;
      if (t.includes(genus.toLowerCase())) score += 2;
      if (t.includes(sp.names.de.toLowerCase())) score += 3;
      if (/public domain|pd/i.test(c.licence ?? '')) score += 2;
      if (!plates.has(c.title)) plates.set(c.title, { ...c, score });
    }
  }
  const audio = (await search(`"${sci}" filetype:audio`, 20)).filter((c) => /audio|ogg/.test(c.mime ?? ''));
  out[sp.id] = { plates: [...plates.values()].sort((a, b) => b.score - a.score).slice(0, 6), audio };
  await writeJson(file, out);
  console.log(sp.id.padEnd(28), 'plates', out[sp.id].plates.length, 'top:', out[sp.id].plates[0]?.title ?? '-', '| audio', audio.length);
}
