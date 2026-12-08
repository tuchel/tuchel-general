import { getCollection } from 'astro:content';
import mediaJson from '../data/media.json';
import occJson from '../data/occurrence-summary.json';
import standingJson from '../../../data/standing.json';
import type { SpeciesData } from '../content.config';

export const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');
/** Internal link or asset path that respects the deploy base. */
export const url = (p = '') => BASE + p.replace(/^\//, '');

export interface MediaCredit { author: string; licence: string; licenceUrl?: string; source: string; sourceName: string }
export interface Photo extends MediaCredit { file: string; widths: number[]; width: number; height: number; place?: string; observed?: string }
export interface Plate extends MediaCredit { file: string; widths: number[]; width: number; height: number; work?: string; year?: string; cropped?: boolean }
export interface Recording extends MediaCredit { file: string; sonogram: string; duration: number; maxHz: number; xenoCanto?: string; kind?: string }
export interface Occurrence { gbifKey: number; bavaria: { records: number; byMonth: number[]; cells: number }; local: { records: number; byMonth: number[]; radiusKm: number } }

export interface Standing { category: string; abundance: string; de: string; list: string; url: string }
export interface Species extends SpeciesData {
  id: string;
  photos: Photo[];
  plate: Plate | null;
  audio: Recording | null;
  occ: Occurrence;
  /** Bavarian Red List entry, where the species is assessed. */
  standing: Standing | null;
  /** 1 (everywhere) to 5 (rare): how likely a visitor is to meet it around Bernried. */
  band: number;
}

/** The animal groups of the journal, in the order they are offered. */
export const GROUPS = [
  { id: 'bird', one: 'bird', many: 'birds', label: 'Birds', de: 'Vögel' },
  { id: 'mammal', one: 'mammal', many: 'mammals', label: 'Mammals', de: 'Säugetiere' },
  { id: 'amphibian', one: 'amphibian', many: 'amphibians', label: 'Amphibians', de: 'Amphibien' },
  { id: 'reptile', one: 'reptile', many: 'reptiles', label: 'Reptiles', de: 'Reptilien' },
  { id: 'fish', one: 'fish', many: 'fish', label: 'Fish', de: 'Fische' },
  { id: 'butterfly', one: 'butterfly', many: 'butterflies', label: 'Butterflies', de: 'Tagfalter' },
  { id: 'dragonfly', one: 'dragonfly', many: 'dragonflies', label: 'Dragonflies', de: 'Libellen' },
] as const;
export const groupOf = (id: string) => GROUPS.find((g) => g.id === id) ?? GROUPS[0];
export const countLabel = (n: number, group?: string) => { const g = group ? groupOf(group) : null; return `${n.toLocaleString('en-US')} ${g ? (n === 1 ? g.one : g.many) : n === 1 ? 'animal' : 'animals'}`; };

/** The five commonness bands, from the animals everyone meets to the ones few ever see. */
export const BANDS = [
  { n: 1, label: 'Everywhere', short: 'Everywhere', note: 'Hard to miss in its season' },
  { n: 2, label: 'Common', short: 'Common', note: 'Found on most walks in the right place and season' },
  { n: 3, label: 'Fairly common', short: 'Fairly common', note: 'Seen with a little looking' },
  { n: 4, label: 'Scarce', short: 'Scarce', note: 'Takes luck, patience or the right spot' },
  { n: 5, label: 'Rare', short: 'Rare', note: 'Seen here, but rarely' },
] as const;

/** Bavarian Red List categories worth a badge, in the list's own wording. */
export const RED_LIST: Record<string, { label: string; de: string }> = {
  '0': { label: 'Extinct in Bavaria', de: 'ausgestorben' },
  '1': { label: 'Critically endangered in Bavaria', de: 'vom Aussterben bedroht' },
  '2': { label: 'Endangered in Bavaria', de: 'stark gefährdet' },
  '3': { label: 'Vulnerable in Bavaria', de: 'gefährdet' },
  G: { label: 'Threatened in Bavaria, extent unknown', de: 'Gefährdung unbekannten Ausmaßes' },
  R: { label: 'Very rare in Bavaria', de: 'extrem selten' },
  V: { label: 'Near threatened in Bavaria', de: 'Vorwarnliste' },
};
/** The badge for a species. The birds' list covers them as breeding birds only, and says so. */
export const redList = (s: { standing: Standing | null; group: string }) => {
  const r = s.standing && RED_LIST[s.standing.category];
  if (!r) return null;
  return { cat: s.standing!.category, label: s.group === 'bird' ? `${r.label} as a breeding bird` : r.label, de: r.de };
};

/** What the year ribbon's marks mean for each group. */
export const YEAR_WORDS: Record<string, { present: string; peak: string; breeding: string; voice: string; passage: string }> = {
  bird: { present: 'here', peak: 'most numerous', breeding: 'breeding', voice: 'in voice', passage: 'on passage' },
  mammal: { present: 'active', peak: 'most often seen', breeding: 'young born', voice: 'calling', passage: 'on the move' },
  amphibian: { present: 'active', peak: 'at the ponds', breeding: 'spawning', voice: 'calling', passage: 'migrating to the ponds' },
  reptile: { present: 'active', peak: 'most often seen', breeding: 'eggs and young', voice: 'calling', passage: 'on the move' },
  fish: { present: 'here', peak: 'easiest to see', breeding: 'spawning', voice: 'calling', passage: 'on the move' },
  butterfly: { present: 'on the wing', peak: 'most numerous', breeding: 'caterpillars', voice: 'calling', passage: 'migrating' },
  dragonfly: { present: 'on the wing', peak: 'most numerous', breeding: 'laying eggs', voice: 'calling', passage: 'migrating' },
};
export const yearWords = (group: string) => YEAR_WORDS[group] ?? YEAR_WORDS.bird;

const media = mediaJson as unknown as Record<string, { photos: Photo[]; plate: Plate | null; audio: Recording | null }>;
const occ = occJson as unknown as Record<string, Occurrence>;
const standingAll = standingJson as unknown as Record<string, Standing>;
/** Bavaria-wide abundance from the Red List (sh very common ... es extremely rare) on the journal's 1-5 scale. */
const ABUNDANCE: Record<string, number> = { sh: 1, h: 2, mh: 3, s: 4, ss: 5, es: 5, ex: 5 };
export const occMeta = (occJson as any)._meta as { snapshot: string; years: string; source: string };

/** Typewriter quotes in the content files become curly ones on the page. */
const curly = <T,>(v: T): T => (typeof v === 'string' ? v.replace(/"([^"]+)"/g, '“$1”') : Array.isArray(v) ? v.map(curly) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, curly(x)])) : v) as T;

let cache: Species[] | undefined;
export async function allSpecies(): Promise<Species[]> {
  if (cache) return cache;
  const entries = await getCollection('species');
  const list = entries
    .map((e) => ({ id: e.id, ...curly(e.data), photos: media[e.id]?.photos ?? [], plate: media[e.id]?.plate ?? null, audio: media[e.id]?.audio ?? null, occ: occ[e.id], standing: standingAll[e.id] ?? null, band: 3 }))
    .sort((a, b) => a.names.en.localeCompare(b.names.en));
  // Commonness: local records ranked within the species' own group (birds are reported far more often than bats
  // or beetles, so only like is compared with like), averaged with the Red List's Bavaria-wide abundance where it
  // exists. Rarer and passing species are at least scarce; a value set in the species file wins.
  for (const g of new Set(list.map((s) => s.group))) {
    const members = list.filter((s) => s.group === g).sort((a, b) => (b.occ?.local.records ?? 0) - (a.occ?.local.records ?? 0));
    members.forEach((s, i) => {
      const local = 1 + Math.min(4, Math.floor((i / Math.max(1, members.length)) * 5));
      const bav = ABUNDANCE[s.standing?.abundance ?? ''];
      let band = bav ? Math.round((local + bav) / 2 + 0.01) : local;
      if (s.tier === 'brief') band = Math.max(band, 4);
      if (!(s.occ?.local.records)) band = 5;
      s.band = s.commonness ?? band;
    });
  }
  cache = list;
  return cache;
}

export const srcset = (m: { file: string; widths: number[] }) => m.widths.map((w) => `${url(m.file)}-${w}.webp ${w}w`).join(', ');
export const src = (m: { file: string; widths: number[] }, want = 700) => {
  const w = m.widths.find((x) => x >= want) ?? m.widths[m.widths.length - 1];
  return `${url(m.file)}-${w}.webp`;
};

export const STATUS_LABEL: Record<SpeciesData['status'], string> = {
  resident: 'Year-round resident',
  summer: 'Summer visitor',
  winter: 'Winter visitor',
  passage: 'Passage migrant',
  vagrant: 'Rare visitor',
};

/** Status words that fit the group: a frog is not a "year-round resident" in the way a bird is. */
export const statusLabel = (s: { status: SpeciesData['status']; group: string; origin?: string }) => {
  const base = s.group === 'bird' ? STATUS_LABEL[s.status] : s.status === 'resident' ? 'Lives here' : s.status === 'summer' ? 'Summer migrant' : STATUS_LABEL[s.status];
  return s.origin === 'introduced' ? `${base} · introduced` : base;
};

export const isFull = (s: { tier: SpeciesData['tier'] }) => s.tier === 'full';

/** What a species is doing in a given month (1-12), most notable first. */
export function monthActivity(s: SpeciesData, m: number) {
  const p = s.phenology;
  return {
    present: p.present.includes(m),
    peak: p.peak.includes(m),
    breeding: p.breeding.includes(m),
    voice: p.voice.includes(m),
    passage: p.passage.includes(m),
  };
}
