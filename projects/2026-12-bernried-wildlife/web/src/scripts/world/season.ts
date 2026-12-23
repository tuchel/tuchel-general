// The colors of the year. Four hand-mixed boxes of pigment, blended by month, so April really is between March and May.
/** Unpainted paper. */
export const PAPER = '#f8f2e5';

export interface Palette {
  skyTop: string; skyMid: string; skyLow: string; sun: string;
  far: string; farLight: string; near: string; nearLight: string;
  wood: string; woodLight: string; deep: string;
  leafA: string; leafB: string; leafC: string; pine: string; pineLight: string;
  floor: string; floorLight: string; litterA: string; litterB: string;
  meadow: string; meadowLight: string; blade: string; bladeLight: string; flowerA: string; flowerB: string; flowerC: string;
  reed: string; reedLight: string; plume: string;
  water: string; waterLight: string; waterDark: string; mid: string; abyss: string; ink: string;
  /** 0 to 1: how much leaf is on the trees, how much snow is on everything, how many flowers are out. */
  leaf: number; snow: number; bloom: number; blossom: number;
}

const winter: Palette = {
  skyTop: '#7f9fcf', skyMid: '#b9cfe6', skyLow: '#f3d3c4', sun: '#f9e3bd',
  far: '#9fb1d8', farLight: '#fbf8f1', near: '#7c91bd', nearLight: '#f4f3f0',
  wood: '#5d4a4a', woodLight: '#a48873', deep: '#6f84a6',
  leafA: '#b98255', leafB: '#d0a06a', leafC: '#94664b', pine: '#48696c', pineLight: '#75948c',
  floor: '#cfd9ec', floorLight: '#fbf9f4', litterA: '#a8744c', litterB: '#cd9b62',
  meadow: '#dce3ef', meadowLight: '#fbf9f4', blade: '#b79a6c', bladeLight: '#dcc394', flowerA: '#97704f', flowerB: '#bf9a6a', flowerC: '#7f6050',
  reed: '#c39a58', reedLight: '#e2c48b', plume: '#93674a',
  water: '#7fb0bd', waterLight: '#d3e6e2', waterDark: '#5689a4', mid: '#3a6590', abyss: '#26365f', ink: '#2b3350',
  leaf: 0.05, snow: 1, bloom: 0, blossom: 0,
};
const spring: Palette = {
  skyTop: '#7fb2dd', skyMid: '#bfdcec', skyLow: '#f7ecc4', sun: '#fbeeb8',
  far: '#94aed8', farLight: '#fbf8f1', near: '#7ba1b4', nearLight: '#b5cdb2',
  wood: '#66504c', woodLight: '#a98a72', deep: '#5d8474',
  leafA: '#a8c25c', leafB: '#d0db83', leafC: '#7ba556', pine: '#4a7564', pineLight: '#7ba07b',
  floor: '#86a566', floorLight: '#b9cb83', litterA: '#fbf6ea', litterB: '#f3e59a',
  meadow: '#a0be66', meadowLight: '#cbd985', blade: '#79a350', bladeLight: '#c3d67c', flowerA: '#edc53f', flowerB: '#fdf8ec', flowerC: '#cf95bd',
  reed: '#c1ae6a', reedLight: '#e1d59d', plume: '#a07f58',
  water: '#7cc0bc', waterLight: '#d5ecdc', waterDark: '#4f98a8', mid: '#377298', abyss: '#263c68', ink: '#2a3d50',
  leaf: 0.7, snow: 0, bloom: 0.8, blossom: 1,
};
const summer: Palette = {
  skyTop: '#6ba4d8', skyMid: '#acd3ea', skyLow: '#f8e6b3', sun: '#fcebae',
  far: '#8ba7d3', farLight: '#e6ebf1', near: '#6f9aa8', nearLight: '#9fc0a5',
  wood: '#5f4745', woodLight: '#a38068', deep: '#4c7562',
  leafA: '#7fa551', leafB: '#b5c86a', leafC: '#588653', pine: '#40695a', pineLight: '#719672',
  floor: '#6f9560', floorLight: '#a5bd74', litterA: '#cfd886', litterB: '#e3a0ab',
  meadow: '#b3bf62', meadowLight: '#e2d886', blade: '#86a352', bladeLight: '#e5d98c', flowerA: '#df6a4c', flowerB: '#8c78bf', flowerC: '#fdf8ec',
  reed: '#87a565', reedLight: '#bdcd84', plume: '#996d74',
  water: '#70b9b8', waterLight: '#cfecdd', waterDark: '#458fa4', mid: '#336c95', abyss: '#243a68', ink: '#2a3a50',
  leaf: 1, snow: 0, bloom: 1, blossom: 0,
};
const autumn: Palette = {
  skyTop: '#8b9fce', skyMid: '#c9cfe2', skyLow: '#f6cfa0', sun: '#f9dfa8',
  far: '#a3a8d2', farLight: '#f7f4f0', near: '#8a8cae', nearLight: '#c1a98f',
  wood: '#5c4546', woodLight: '#a07c69', deep: '#8a6156',
  leafA: '#d98c43', leafB: '#ebbd58', leafC: '#b65f3f', pine: '#4a6c60', pineLight: '#789278',
  floor: '#c0805a', floorLight: '#dfa866', litterA: '#ecc262', litterB: '#c8593d',
  meadow: '#c4b169', meadowLight: '#e8d08b', blade: '#a59556', bladeLight: '#e9d594', flowerA: '#b780b6', flowerB: '#fbf1d5', flowerC: '#9a6a52',
  reed: '#cc9950', reedLight: '#ebc684', plume: '#8d5d49',
  water: '#79a9b1', waterLight: '#f0dcbc', waterDark: '#547f98', mid: '#3d6189', abyss: '#29355e', ink: '#353050',
  leaf: 0.85, snow: 0, bloom: 0.25, blossom: 0,
};

const S = { w: winter, p: spring, s: summer, a: autumn };
// [from, to, share of the second]
const YEAR: [keyof typeof S, keyof typeof S, number][] = [
  ['w', 'w', 0], ['w', 'w', 0], ['w', 'p', 0.55], ['p', 'p', 0], ['p', 's', 0.35], ['s', 's', 0],
  ['s', 's', 0], ['s', 'a', 0.15], ['s', 'a', 0.5], ['a', 'a', 0], ['a', 'w', 0.35], ['w', 'w', 0],
];

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const toRgb = rgb;
export const mix = (a: string, b: string, t: number) => {
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

/** A box of pigment part of the way from one to another. */
export function between(a: Palette, b: Palette, t: number): Palette {
  const A = a as any, B = b as any, out: any = {};
  for (const k of Object.keys(A)) out[k] = typeof A[k] === 'number' ? A[k] + (B[k] - A[k]) * t : mix(A[k], B[k], t);
  return out;
}

export function palette(month: number): Palette {
  const [a, b, t] = YEAR[month - 1];
  const out = between(S[a], S[b], t);
  if (month === 11 || month === 3) out.snow = 0;
  return out;
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
