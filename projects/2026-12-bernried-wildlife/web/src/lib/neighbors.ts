// Everything the pages know about an animal beyond its species file: its one-line introduction, its cut-out,
// and where in the picture it lives.
import { allSpecies, url, type MediaCredit, type Species } from './site';
import cutJson from '../data/cutouts.json';
import linesRaw from '../../../data/lines.txt?raw';

export interface Cut { w: number; h: number; hue: number; chroma: number; light: number; bg: string; ink: string; photo: number; air: boolean; credit?: MediaCredit }
export type Zone = 'sky' | 'canopy' | 'floor' | 'meadow' | 'reeds' | 'surface' | 'shallows' | 'open' | 'deep';
/** How it holds itself in the picture. */
export type Pose = 'fly' | 'flit' | 'sit' | 'stand' | 'float' | 'swim';
export interface Neighbor extends Species { line: string; cut: Cut; zone: Zone; pose: Pose; cm: number; credit: MediaCredit }

const cuts = cutJson as unknown as Record<string, Cut>;
const lines = Object.fromEntries((linesRaw as string).trim().split('\n').map((l) => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1).replace(/"([^"]+)"/g, '“$1”').replace(/'/g, '’')]; }));

const set = (s: string) => new Set(s.split(/\s+/));
const FLOOR = set('eurasian-wren european-robin dunnock common-blackbird eurasian-woodcock song-thrush brambling red-fox roe-deer european-badger european-hedgehog european-mole wood-mouse bank-vole yellow-necked-mouse common-shrew least-weasel house-mouse brown-rat slow-worm common-adder common-lizard common-toad agile-frog yellow-bellied-toad ring-ouzel redwing');
const TREE = set('peregrine-falcon northern-goshawk merlin red-squirrel edible-dormouse beech-marten brown-long-eared-bat common-noctule common-pipistrelle nathusius-pipistrelle brandts-bat whiskered-bat');
const MEADOW = set('stoat brown-hare sand-lizard white-stork black-stork common-crane northern-lapwing eurasian-curlew european-golden-plover rook carrion-crow western-jackdaw griffon-vulture eurasian-hoopoe great-grey-shrike egyptian-goose');
const REEDS = set('grey-heron little-egret eurasian-bittern water-rail common-kingfisher marsh-frog pool-frog common-frog european-tree-frog white-throated-dipper grey-wagtail white-wagtail dunlin ruff common-greenshank common-sandpiper wood-sandpiper green-sandpiper common-snipe black-tern caspian-tern eurasian-penduline-tit');
const SURFACE = set('eurasian-beaver eurasian-otter muskrat grass-snake grey-phalarope common-moorhen');
const FISH: Record<string, Zone> = { 'starnberg-whitefish': 'open', 'brown-trout': 'open', 'european-eel': 'open', 'wels-catfish': 'open', 'alpine-char': 'deep', burbot: 'deep' };

export function place(s: Species, cut: Cut): [Zone, Pose] {
  const h = s.habitats[0];
  if (s.group === 'fish') return [FISH[s.id] ?? 'shallows', 'swim'];
  if (s.id.endsWith('newt')) return ['shallows', 'swim'];
  if (s.id === 'daubentons-bat') return ['reeds', 'fly'];
  if (cut.air) return ['sky', 'fly'];
  if (FLOOR.has(s.id)) return ['floor', 'stand'];
  if (TREE.has(s.id)) return ['canopy', 'sit'];
  if (MEADOW.has(s.id)) return ['meadow', 'stand'];
  if (REEDS.has(s.id)) return ['reeds', 'stand'];
  if (SURFACE.has(s.id)) return ['surface', 'float'];
  if (s.group === 'butterfly') return [h === 'forest' || h === 'park' ? 'floor' : 'meadow', 'flit'];
  if (s.group === 'dragonfly') return ['reeds', 'flit'];
  if (h === 'forest' || h === 'park') return ['canopy', 'sit'];
  if (h === 'meadow') return ['meadow', 'stand'];
  if (h === 'reed') return ['reeds', 'sit'];
  return ['surface', 'float'];
}

let cache: Neighbor[] | undefined;
export async function neighbors(): Promise<Neighbor[]> {
  if (cache) return cache;
  const out: Neighbor[] = [];
  for (const s of await allSpecies()) {
    const cut = cuts[s.id];
    if (!cut) { if (import.meta.env.DEV || process.env.ALLOW_MISSING) continue; throw new Error(`no cut-out for ${s.id}`); }
    if (!lines[s.id]) throw new Error(`no line for ${s.id}`);
    const [zone, pose] = place(s, cut), cm = (s.size.lengthCm[0] + s.size.lengthCm[1]) / 2;
    out.push({ ...s, line: lines[s.id], cut, zone, pose, cm, credit: cut.credit ?? s.photos[cut.photo - 1] });
  }
  cache = out;
  return out;
}

export const cutSrc = (id: string, size: 160 | 440 | 1000) => url(`media/cut/${id}-${size}.webp`);
/** Width and height of a cut-out when its longer side is `long`. */
export const cutBox = (c: Cut, long: number) => (c.w >= c.h ? { w: long, h: Math.round((long * c.h) / c.w) } : { h: long, w: Math.round((long * c.w) / c.h) });
export const isHome = (s: Species, m: number) => s.phenology.present.includes(m);

export const ZONES: Record<Zone, { en: string; de: string }> = {
  sky: { en: 'Sky', de: 'Himmel' }, canopy: { en: 'Treetops', de: 'Baumkronen' }, floor: { en: 'Forest floor', de: 'Waldboden' }, meadow: { en: 'Meadow', de: 'Wiese' },
  reeds: { en: 'Reeds', de: 'Schilf' }, surface: { en: 'Lake', de: 'See' }, shallows: { en: 'Shallows', de: 'Flachwasser' }, open: { en: 'Open water', de: 'Freiwasser' }, deep: { en: 'The deep', de: 'Die Tiefe' },
};
