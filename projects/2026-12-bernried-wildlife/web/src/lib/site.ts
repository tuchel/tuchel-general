import { getCollection } from 'astro:content';
import mediaJson from '../data/media.json';
import occJson from '../data/occurrence-summary.json';
import type { SpeciesData } from '../content.config';

export const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');
/** Internal link or asset path that respects the deploy base. */
export const url = (p = '') => BASE + p.replace(/^\//, '');

export interface MediaCredit { author: string; licence: string; licenceUrl?: string; source: string; sourceName: string }
export interface Photo extends MediaCredit { file: string; widths: number[]; width: number; height: number; place?: string; observed?: string }
export interface Plate extends MediaCredit { file: string; widths: number[]; width: number; height: number; work?: string; year?: string; cropped?: boolean }
export interface Recording extends MediaCredit { file: string; sonogram: string; duration: number; maxHz: number; xenoCanto?: string; kind?: string }
export interface Occurrence { gbifKey: number; bavaria: { records: number; byMonth: number[]; cells: number }; local: { records: number; byMonth: number[]; radiusKm: number } }

export interface Species extends SpeciesData {
  id: string;
  photos: Photo[];
  plate: Plate | null;
  audio: Recording | null;
  occ: Occurrence;
}

const media = mediaJson as unknown as Record<string, { photos: Photo[]; plate: Plate | null; audio: Recording | null }>;
const occ = occJson as unknown as Record<string, Occurrence>;
export const occMeta = (occJson as any)._meta as { snapshot: string; years: string; source: string };

/** Typewriter quotes in the content files become curly ones on the page. */
const curly = <T,>(v: T): T => (typeof v === 'string' ? v.replace(/"([^"]+)"/g, '“$1”') : Array.isArray(v) ? v.map(curly) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, curly(x)])) : v) as T;

let cache: Species[] | undefined;
export async function allSpecies(): Promise<Species[]> {
  if (cache) return cache;
  const entries = await getCollection('species');
  cache = entries
    .map((e) => ({ id: e.id, ...curly(e.data), photos: media[e.id]?.photos ?? [], plate: media[e.id]?.plate ?? null, audio: media[e.id]?.audio ?? null, occ: occ[e.id] }))
    .sort((a, b) => a.names.en.localeCompare(b.names.en));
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
