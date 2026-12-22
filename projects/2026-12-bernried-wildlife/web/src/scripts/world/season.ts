// The colors of the year. Four hand-mixed palettes, blended by month, so April really is between March and May.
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
  skyTop: '#2a5bb8', skyMid: '#8fc0ee', skyLow: '#ffc9bd', sun: '#fff1d6',
  far: '#7f9bd6', farLight: '#ffffff', near: '#4d6fb0', nearLight: '#f3f6ff',
  wood: '#3f2f3f', woodLight: '#8a6a6c', deep: '#24406b',
  leafA: '#a8683a', leafB: '#c98947', leafC: '#80482e', pine: '#17404d', pineLight: '#2c6a69',
  floor: '#c4d3f5', floorLight: '#ffffff', litterA: '#9a5b34', litterB: '#c98a4a',
  meadow: '#d5e0fa', meadowLight: '#ffffff', blade: '#c09a63', bladeLight: '#e4c58d', flowerA: '#8b5e3c', flowerB: '#b98852', flowerC: '#6e4a3a',
  reed: '#c98a35', reedLight: '#efc06a', plume: '#8a4f2b',
  water: '#2c86a8', waterLight: '#a9e0ea', waterDark: '#1c5d88', mid: '#0d3a6e', abyss: '#040817', ink: '#0f1c45',
  leaf: 0.05, snow: 1, bloom: 0, blossom: 0,
};
const spring: Palette = {
  skyTop: '#2f7fe0', skyMid: '#8fd0f7', skyLow: '#fff2b0', sun: '#fffbe0',
  far: '#6c93d8', farLight: '#f7fbff', near: '#3f7fa0', nearLight: '#8fc0a0',
  wood: '#4a3038', woodLight: '#8e5f55', deep: '#1f5a4a',
  leafA: '#9fd23c', leafB: '#d3ea5b', leafC: '#5fae3a', pine: '#1c5a4a', pineLight: '#3d8a5a',
  floor: '#3f7d3c', floorLight: '#7fb84a', litterA: '#ffffff', litterB: '#fff08a',
  meadow: '#5fb63f', meadowLight: '#a9dc4a', blade: '#3d9438', bladeLight: '#b7e455', flowerA: '#ffd62e', flowerB: '#ffffff', flowerC: '#e58bd0',
  reed: '#b9a145', reedLight: '#e6d37a', plume: '#94693a',
  water: '#1f9db0', waterLight: '#b5f0e4', waterDark: '#0f6f95', mid: '#0b427c', abyss: '#040a1c', ink: '#0d2a50',
  leaf: 0.7, snow: 0, bloom: 0.8, blossom: 1,
};
const summer: Palette = {
  skyTop: '#1467d2', skyMid: '#63bdf5', skyLow: '#ffe28c', sun: '#fff6c8',
  far: '#5f86cf', farLight: '#d9e4fb', near: '#2f6f8c', nearLight: '#5aa08a',
  wood: '#42292f', woodLight: '#86524a', deep: '#10432f',
  leafA: '#3f9a3a', leafB: '#86c743', leafC: '#1f6b38', pine: '#124a3c', pineLight: '#2f7a4e',
  floor: '#245c37', floorLight: '#4f9440', litterA: '#c8e05a', litterB: '#ff8fb0',
  meadow: '#8db83a', meadowLight: '#e2d64e', blade: '#5c9a35', bladeLight: '#f0df6c', flowerA: '#ff5a3c', flowerB: '#7a4fd0', flowerC: '#ffffff',
  reed: '#4f9443', reedLight: '#9fd05a', plume: '#8c4a5c',
  water: '#0f93a8', waterLight: '#a8f0dc', waterDark: '#0b638a', mid: '#093b75', abyss: '#03081a', ink: '#0b2448',
  leaf: 1, snow: 0, bloom: 1, blossom: 0,
};
const autumn: Palette = {
  skyTop: '#3558b0', skyMid: '#a9b6e0', skyLow: '#ffb469', sun: '#ffe7b0',
  far: '#7d84c4', farLight: '#eef0ff', near: '#5b5f8f', nearLight: '#a8876a',
  wood: '#3b2430', woodLight: '#84504a', deep: '#5a2a24',
  leafA: '#e8791c', leafB: '#ffc02e', leafC: '#bf3a1e', pine: '#1c4640', pineLight: '#3c7050',
  floor: '#a8461f', floorLight: '#e58a2a', litterA: '#ffc53a', litterB: '#d63f22',
  meadow: '#b9a03a', meadowLight: '#ecc95a', blade: '#96822f', bladeLight: '#f2d679', flowerA: '#c25fc0', flowerB: '#fff0c0', flowerC: '#8c4a30',
  reed: '#d08a2c', reedLight: '#f5bf55', plume: '#7c3f2a',
  water: '#2a7f95', waterLight: '#ffd9a0', waterDark: '#1c5578', mid: '#0f3768', abyss: '#040716', ink: '#241a45',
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

export function palette(month: number): Palette {
  const [a, b, t] = YEAR[month - 1];
  const A = S[a] as any, B = S[b] as any;
  const out: any = {};
  for (const k of Object.keys(A)) out[k] = typeof A[k] === 'number' ? A[k] + (B[k] - A[k]) * t : mix(A[k], B[k], t);
  if (month === 11 || month === 3) out.snow = 0;
  return out;
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
