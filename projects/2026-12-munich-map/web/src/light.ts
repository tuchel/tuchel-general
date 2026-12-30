import { Color } from 'three'

/** Height of the sun over Munich in degrees. Accurate to about half a degree. */
export function sunHeight(date = new Date()) {
  const rad = Math.PI / 180
  const d = date.getTime() / 864e5 + 2440587.5 - 2451545
  const g = (357.529 + 0.98560028 * d) * rad
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad
  const e = 23.439 * rad
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l))
  const dec = Math.asin(Math.sin(e) * Math.sin(l))
  const hour = (18.697374558 + 24.06570982441908 * d) * 15 * rad + 11.5755 * rad - ra
  const lat = 48.1374 * rad
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hour)) / rad
}

/** 0 in daylight, 1 once the sun is 6 degrees below the horizon. */
export const darkness = (height: number) => Math.min(1, Math.max(0, (4 - height) / 10))

const PAIRS = {
  sky: ['#dff0f8', '#0a1c33'],
  ground: ['#d3e8f2', '#12304a'],
  town: ['#e3f1f8', '#173a57'],
  green: ['#a5d69b', '#174650'],
  park: ['#86c97a', '#1a4f55'],
  water: ['#39a9dc', '#0b2a55'],
  road: ['#ffffff', '#2b4c68'],
  major: ['#ffffff', '#f6c921'],
  rail: ['#b9c4cb', '#264058'],
  tree: ['#4fae62', '#1f6658'],
  building: ['#ffffff', '#3b6485'],
  plot: ['#fdfdf8', '#2d5878'],
  dim: ['#b3c9d6', '#2f5068'],
  sun: ['#ffffff', '#9cc4ff'],
  above: ['#ffffff', '#7fb0e8'],
  below: ['#8fc3e2', '#14263d'],
  alps: ['#ffffff', '#3d6484'],
} satisfies Record<string, [string, string]>
export type Paint = keyof typeof PAIRS

const day = new Color()
const dark = new Color()
export const paint = (name: Paint, night: number, out = new Color()) =>
  out.copy(day.set(PAIRS[name][0]).lerp(dark.set(PAIRS[name][1]), night))
