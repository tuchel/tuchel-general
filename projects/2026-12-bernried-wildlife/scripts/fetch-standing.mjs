// Bavarian Red List status and Bavaria-wide abundance for every species in the journal.
// Source: Bayerisches Landesamt für Umwelt (LfU), Rote Listen gefährdeter Tiere Bayerns, published as
// spreadsheets at https://www.lfu.bayern.de/natur/rote_listen_bayern/rote_liste_tiere/2016/index.htm
// Writes data/standing.json, which the site reads for the Red List badge and the "common to rare" order.
// Usage: node scripts/fetch-standing.mjs
import path from 'node:path';
import { DATA, download, loadSpecies, requireWeb, writeJson } from './lib.mjs';

const AdmZip = requireWeb('adm-zip');
const BASE = 'https://www.lfu.bayern.de/natur/rote_listen_bayern/rote_liste_tiere/2016/doc/';
// file, title, year, and per sheet: column of the category, the scientific name, the German name and the current abundance
const LISTS = [
  { file: 'rl_brutvoegel_bayern_gesamt.xlsx', title: 'Brutvögel', year: 2016, cols: [[0, 2, 1, 4]] },
  { file: 'rl_saeugetiere_bayern_gesamt.xlsx', title: 'Säugetiere', year: 2017, cols: [[0, 3, 2, 4]] },
  { file: 'rl_amp_rept2019_tabelle.xlsx', title: 'Amphibien und Reptilien', year: 2019, cols: [[0, 3, 2, 4], [0, 3, 2, 4]] },
  { file: 'rl_fische_rundmaeuler.xlsx', title: 'Fische und Rundmäuler', year: 2021, cols: [[0, 2, 3, 4]] },
  { file: 'rl_tagfalter_bayern_gesamt.xlsx', title: 'Tagfalter', year: 2016, cols: [[0, 1, 2, 3]] },
  { file: 'rl_libellen_bayern_gesamt.xlsx', title: 'Libellen', year: 2017, cols: [[0, 2, 3, 4]] },
];
// Names the journal uses that the Red Lists file under another genus.
const SYNONYMS = {
  'Plebejus optilete': 'Plebeius optilete', 'Plebejus argus': 'Plebeius argus', 'Cyaniris semiargus': 'Polyommatus semiargus',
  'Hamearis lucina': 'Hamaeris lucina', // spelled so in the list
};

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function readXlsx(file) {
  const zip = new AdmZip(file);
  const sst = zip.getEntry('xl/sharedStrings.xml');
  const strings = sst ? [...zip.readAsText(sst).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''))) : [];
  const sheets = zip.getEntries().filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.entryName)).sort((a, b) => a.entryName.localeCompare(b.entryName, 'en', { numeric: true }));
  return sheets.map((e) => {
    const rows = [];
    for (const r of zip.readAsText(e).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = [];
      for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const col = [...c[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const v = c[3]?.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? c[3]?.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1];
        if (v == null) continue;
        row[col] = /t="s"/.test(c[2]) ? strings[Number(v)] : decode(v);
      }
      rows.push(row);
    }
    return rows;
  });
}

const table = {};
for (const l of LISTS) {
  const file = await download(BASE + l.file, `redlist/${l.file}`);
  readXlsx(file).forEach((rows, i) => {
    const cols = l.cols[i]; if (!cols) return;
    const [ci, si, di, ai] = cols;
    for (const r of rows) {
      const sci = String(r[si] ?? '').replace(/\s+/g, ' ').trim();
      if (!/^[A-Z][a-z]+ [a-z-]+/.test(sci)) continue;
      const key = sci.split(' ').slice(0, 2).join(' ');
      if (table[key]) continue;
      table[key] = { category: String(r[ci] ?? '').trim(), abundance: String(r[ai] ?? '').trim(), de: String(r[di] ?? '').trim(), list: `Rote Liste Bayern: ${l.title} (${l.year})`, url: BASE + l.file };
    }
  });
}

const out = { _meta: { source: 'Bayerisches Landesamt für Umwelt, Rote Listen gefährdeter Tiere Bayerns', url: 'https://www.lfu.bayern.de/natur/rote_listen_bayern/rote_liste_tiere/2016/index.htm', fetched: new Date().toISOString().slice(0, 10) } };
let found = 0;
for (const s of await loadSpecies()) {
  const sci = s.names.scientific; const hit = table[sci] ?? table[SYNONYMS[sci]];
  if (hit) { out[s.id] = hit; found++; }
}
await writeJson(path.join(DATA, 'standing.json'), out);
console.log(`Red List and abundance for ${found} species.`);
