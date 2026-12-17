/**
 * The Tuchel Indicator: a one-line reading that opens onto its evidence.
 *
 * The figure has three panels on one 0–100 scale. The history draws credit, mood, and their mean over time;
 * the map plots credit against mood, one dot per trading day shaded by date, with the score's bands as diagonals;
 * the third draws the score at every possible next close. A what-if next close, set in the bar above the figure
 * or by dragging on any panel, lands in all three. A past day lights in the history and the map at once.
 */
import { useMemo, useState } from 'react';

import {
  AxisX, AxisY, Bars, Dots, Figure, Line, Rules, Texts, c, d3,
  type Bar, type Dot, type Label, type RenderMode, type Rule, type Tip,
} from '../../../../shared/charts/src/index.ts';
import { PRICES, Q1_27_GUIDE, QUARTERS } from './data.ts';
import { BANDS, HELD, HORIZON, LATEST, READINGS, RECORD, WARMUP, moodName, nextSession, verdict, whatIf, type Reading, type WhatIf } from './tuchel.ts';
import { MARKET_SRC, SHARES } from './sentiment.ts';
import { CONSENSUS, OUTLOOK_SRC, SINCE_RESULTS, closeOn } from './outlook.ts';

const t = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const day = (iso: string) => new Date(t(iso)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const usd = (v: number) => `$${v.toFixed(2)}`;
const n0 = (v: number) => String(Math.round(v));
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)}%`;

const first = READINGS[0];
const high = READINGS.reduce((a, r) => (r.score > a.score ? r : a));
const side = (r: Reading) => (r.verdict.id.endsWith('buy') ? 'buy' : r.verdict.id.endsWith('sell') ? 'sell' : 'hold');
// The run of days, ending today, on the same side of the gauge.
const runStart = READINGS[READINGS.length - 1 - [...READINGS].reverse().findIndex((r) => side(r) !== side(LATEST)) + 1] ?? first;
const low = RECORD[0];
const sells = READINGS.filter((r) => side(r) === 'sell' && r.forward !== undefined);
const sellMean = sells.length ? sells.reduce((a, r) => a + r.forward!, 0) / sells.length : undefined;

function tip(r: Reading): Tip {
  const rows: Array<[string, string]> = [
    ['Reading', `${r.verdict.label}, ${n0(r.score)}`],
    ['Execution credit', n0(r.credit)],
    ['Market mood', `${n0(r.mood)}, ${moodName(r.mood)}`],
    ['Close', usd(r.close)],
  ];
  if (r.forward !== undefined) rows.push([`${HORIZON} trading days later`, pct(r.forward)]);
  return { title: `${day(r.date)}, 2026`, rows };
}

/** Time on the map, 0 to 1: close to the page's ground for the first reading, full blue for the latest. */
const ramp = (f: number) => `color-mix(in srgb, ${c('series1')} ${Math.round(18 + 82 * f)}%, ${c('halo')})`;
const span = Math.max(1, READINGS.length - 1);

/** The what-if always starts on the latest scored point, so by default its circle sits on that point. */
const BASE = LATEST.close;
const STEP = 0.25;
/** The widest the what-if's price range can go: half to twice the latest close, on $5 marks. */
const LIMIT = { lo: Math.floor((BASE * 0.5) / 5) * 5, hi: Math.ceil((BASE * 2) / 5) * 5 };
export type Range = { lo: number; hi: number };
export const NEXT = nextSession(LATEST.date);
/** NEXT's actual close when posted but not yet scored, else its latest intraday price. */
const ACTUAL = PRICES.find((p) => p.date === NEXT && !p.intraday) ?? PRICES.find((p) => p.date === NEXT);
/** The latest posted close, which can run ahead of the latest full reading while FRED catches up. */
const LAST = [...PRICES].reverse().find((p) => !p.intraday) ?? { date: LATEST.date, close: LATEST.close };
export type Scenario = { next: WhatIf; curve: WhatIf[]; ndx: number; range: Range };
/** Every next close the what-if can take at this mood, lowest first. */
const reachFor = (mood: number, ndx: number) => d3.range(LIMIT.lo, LIMIT.hi + STEP / 2, STEP).map((p) => whatIf(p, mood, ndx));
/** The closes at which the reading changes band. */
const cutsOf = (curve: WhatIf[]) =>
  curve.flatMap((w, i) => (i && verdict(curve[i - 1].score).id !== verdict(w.score).id ? [{ p: w.close, label: verdict(w.score).label, up: w.score > curve[i - 1].score }] : []));
/**
 * The what-if's price range moves with the mood and the Nasdaq-100: a quarter either side of the latest close,
 * widened so that every band a price can reach shows with room past its edge, and to take in the chosen price.
 */
function rangeFor(reach: WhatIf[], price: number): Range {
  const pad = BASE * 0.1;
  const cuts = cutsOf(reach).map((cut) => cut.p);
  const lo = Math.min(BASE * 0.75, price, ...cuts.map((v) => v - pad));
  const hi = Math.max(BASE * 1.25, price, ...cuts.map((v) => v + pad));
  return { lo: Math.max(LIMIT.lo, Math.floor(lo / 5) * 5), hi: Math.min(LIMIT.hi, Math.ceil(hi / 5) * 5) };
}
const within = (reach: WhatIf[], r: Range) => reach.filter((w) => w.close >= r.lo && w.close <= r.hi);
/** Price marks for a range: every $20, or every $40 once the range is wide. */
const priceMarks = (r: Range) => { const k = r.hi - r.lo > 160 ? 40 : 20; return d3.range(Math.ceil(r.lo / k) * k, r.hi + 1, k); };
/** A flat close with mood and the Nasdaq-100 held is the latest reading itself, so the default circle sits exactly on it. */
const nextAt = (price: number, mood: number, ndx: number): WhatIf =>
  price === BASE && mood === LATEST.mood && ndx === HELD.ndx
    ? { close: BASE, position: LATEST.position.rank, was: LATEST.was.score, target: LATEST.target.rank, relative: LATEST.relative.rank, sales: LATEST.sales.rank, credit: LATEST.credit, mood: LATEST.mood, score: LATEST.score }
    : whatIf(price, mood, ndx);
const HELD_REACH = reachFor(LATEST.mood, HELD.ndx);
const HELD_RANGE = rangeFor(HELD_REACH, BASE);
const HELD_SCENARIO: Scenario = { next: nextAt(BASE, LATEST.mood, HELD.ndx), curve: within(HELD_REACH, HELD_RANGE), ndx: HELD.ndx, range: HELD_RANGE };
/** The price on the curve whose value is nearest `v`; ties go to the price nearest the current one. */
const nearest = (curve: WhatIf[], f: (w: WhatIf) => number, v: number, now: number) =>
  curve.reduce((a, w) => (Math.abs(f(w) - v) + Math.abs(w.close - now) * 1e-6 < Math.abs(f(a) - v) + Math.abs(a.close - now) * 1e-6 ? w : a)).close;

/** Panel geometry, shared by the figure's height and its drawing. */
function layout(width: number) {
  const wide = width >= 700;
  const ml = 30;
  const hr = wide ? 86 : 72;
  const hTop = 26;
  const hBot = hTop + (wide ? Math.round(Math.min(380, Math.max(280, width * 0.4))) : 240);
  const r2 = hBot + 70;
  const size = wide ? Math.min(Math.round((width - ml) * 0.52), 460) : Math.min(width - ml - 18, 380);
  const p = wide
    ? { x0: ml + size + 70, x1: width - 14, top: r2, bot: r2 + size }
    : { x0: ml, x1: width - 14, top: r2 + size + 70, bot: r2 + size + 70 + 200 };
  return { wide, ml, hr, hTop, hBot, r2, size, p, height: p.bot + 40 };
}

/** Pointer drags on a hit area turn into a price. */
function dragProps(onPrice: ((p: number) => void) | undefined, toPrice: (x: number, y: number) => number) {
  if (!onPrice) return {};
  const at = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    onPrice(toPrice(e.clientX - r.left, e.clientY - r.top));
  };
  return {
    onPointerDown: (e: React.PointerEvent<SVGRectElement>) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); },
    onPointerMove: (e: React.PointerEvent<SVGRectElement>) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); },
  };
}

export function TuchelIndicator({ mode, scenario = HELD_SCENARIO, onPrice }: { mode?: RenderMode; scenario?: Scenario; onPrice?: (p: number) => void }) {
  const { next, curve, range } = scenario;
  const nv = verdict(next.score);
  return (
    <Figure
      id="tuchel-indicator"
      mode={mode}
      headline={[
        'The Tuchel Indicator reads ', { value: LATEST.score, format: n0, from: 50 },
        `, ${LATEST.verdict.label.toLowerCase()}: execution credit `, { value: LATEST.credit, format: n0, from: 50 },
        ', market mood ', { value: LATEST.mood, format: n0, from: 50 },
      ]}
      dek={`Execution credit is how richly SPCX is priced: where the price sits among analyst targets, and how high it stands against those targets and the Nasdaq-100 compared with every day since the IPO. Market mood is the CNN Fear & Greed Index. Both run 0 to 100; the score is their mean. Daily, ${day(first.date)} to ${day(LATEST.date)}, 2026, with a what-if next close.`}
      takeaways={{
        look: `The ringed point past ${day(LATEST.date)}: a close of ${usd(next.close)} would read ${n0(next.score)}, ${nv.label.toLowerCase()}, against ${n0(LATEST.score)} today; the highest score so far was ${n0(high.score)} on ${day(high.date)}.`,
        learn: low.mean !== undefined && sellMean !== undefined
          ? `Scores under 25 were followed by a mean ${pct(low.mean)} move in the close over ${HORIZON} trading days (${low.complete} days); the ${sells.length} scores above 55 by ${pct(sellMean)}.`
          : `The score has ranged from ${n0(Math.min(...READINGS.map((r) => r.score)))} to ${n0(high.score)} over ${READINGS.length} trading days.`,
        scrutinize: `At mood ${n0(next.mood)} no next close from $${range.lo} to $${range.hi} takes the score outside ${n0(curve[0].score)} to ${n0(curve[curve.length - 1].score)}; the gauge has read ${side(LATEST)} since ${day(runStart.date)}.`,
      }}
      note={`Not investment advice. The what-if adds one hypothetical day and ranks it as a real one would be; analyst targets, the market's target premium and the latest quarter's revenue are held. The grey line is the score under the formula used until Dec 17, 2026, before the share of targets below the price joined execution credit. Past readings never change; the first is trading day ${WARMUP + 1}. Bands are CNN's for its index, applied to the score. The map's path darkens with time, as along the history's axis.`}
      keyItems={[
        { label: 'Score', color: c('ink'), shape: 'line' },
        { label: 'Score, formula before Dec 17', color: c('other'), shape: 'line' },
        { label: 'Execution credit', color: c('series1'), shape: 'line' },
        { label: 'Market mood', color: c('series2'), shape: 'line' },
        { label: 'What-if next close', color: c('ink'), shape: 'ring' },
      ]}
      label={`Three panels. The score, execution credit and market mood since ${day(first.date)}, with a what-if next close; a map of credit against mood; and the score at every next close from $${range.lo} to $${range.hi}. The latest score is ${n0(LATEST.score)}, ${LATEST.verdict.label.toLowerCase()}; a close of ${usd(next.close)} would read ${n0(next.score)}.`}
      data={{
        caption: 'Daily readings',
        columns: ['Date', 'Close ($)', 'Execution credit', 'Market mood', 'Score', 'Reading', `Close ${HORIZON} trading days later`],
        rows: [...READINGS].reverse().map((r) => [day(r.date), r.close.toFixed(2), n0(r.credit), r.mood.toFixed(1), n0(r.score), r.verdict.label, r.forward === undefined ? '—' : pct(r.forward)]),
      }}
      height={(w) => layout(w).height}
    >
      {({ width }) => {
        const L = layout(width);
        const { ml, hr, hTop, hBot, r2, size, p } = L;
        const edges = BANDS.slice(1).map((b) => b.from);
        const quarter = [0, 25, 50, 75, 100];
        const tint = (id: string) => (id.endsWith('buy') ? 'var(--up)' : id.endsWith('sell') ? 'var(--down)' : 'transparent');
        const tintO = (id: string) => (id.startsWith('strong') ? 0.08 : 0.04);
        const nb = verdict(next.score);
        const lo = curve[0];
        const hi = curve[curve.length - 1];
        const ghost = { r: 6.5, fill: c('halo'), stroke: c('ink'), strokeWidth: 2.5 };

        // ---- History, with the next session one step past the last reading.
        const hx = d3.scaleLinear().domain([t(first.date), t(NEXT) + 2 * 864e5]).range([ml, width - hr]);
        const hy = d3.scaleLinear().domain([0, 100]).range([hBot, hTop]);
        const lx = hx(t(LATEST.date));
        const nx = hx(t(NEXT));
        const months = d3.range(0, 12).map((m) => Date.UTC(2026, m, 1)).filter((v) => v >= t(first.date) && v < t(NEXT) - 5 * 864e5);
        const hBands: Bar[] = BANDS.filter((b) => b.id !== 'hold').map((b) => ({ id: `hb-${b.id}`, x: ml, w: width - hr - ml, y: hy(b.to), h: hy(b.from) - hy(b.to), fill: tint(b.id), opacity: tintO(b.id) }));
        const bandNames: Label[] = BANDS.map((b) => ({
          id: `band-${b.id}`, x: width - hr + 8, y: hy((b.from + b.to) / 2), baseline: 'middle', text: b.label, anchor: 'start', size: 11.5,
          weight: b.id === nb.id ? 600 : 400, fill: b.id === nb.id ? c('ink') : c('slate'),
        }));
        const series = (id: string, f: (r: Reading) => number, stroke: string, w: number) => (
          <Line spec={{ id, points: READINGS.map((r) => [hx(t(r.date)), hy(f(r))] as const), stroke, width: w }} />
        );
        const scrub: Dot[] = READINGS.map((r, i) => ({
          id: `h${i}`, cx: hx(t(r.date)), cy: hy(r.score), r: 3.5, fill: c('ink'), stroke: c('halo'), strokeWidth: 2, hit: 9,
          label: `${day(r.date)}: score ${n0(r.score)}`, tip: tip(r), keys: [`d${i}`],
        }));
        const hGhost: Rule[] = [
          { id: 'g-reach', x1: nx, x2: nx, y1: hy(hi.score), y2: hy(lo.score), stroke: c('slate'), width: 8, opacity: 0.25 },
          { id: 'g-mood', x1: lx, y1: hy(LATEST.mood), x2: nx, y2: hy(next.mood), stroke: c('series2'), dash: '3 3', width: 1.5 },
          { id: 'g-credit', x1: lx, y1: hy(LATEST.credit), x2: nx, y2: hy(next.credit), stroke: c('series1'), dash: '3 3', width: 1.5 },
          { id: 'g-score', x1: lx, y1: hy(LATEST.score), x2: nx, y2: hy(next.score), stroke: c('ink'), dash: '3 3', width: 2 },
        ];
        const hGhostDots: Dot[] = [
          { id: 'gd-mood', cx: nx, cy: hy(next.mood), r: 3.5, fill: c('series2') },
          { id: 'gd-credit', cx: nx, cy: hy(next.credit), r: 3.5, fill: c('series1') },
          { id: 'gd-score', cx: nx, cy: hy(next.score), ...ghost },
        ];

        // ---- Map: credit across, mood up; the track is every next close at the set mood.
        const mx = d3.scaleLinear().domain([0, 100]).range([ml, ml + size]);
        const my = d3.scaleLinear().domain([0, 100]).range([r2 + size, r2]);
        const diagonals: Rule[] = edges.map((s) => {
          const sum = 2 * s;
          const [a, b] = sum <= 100 ? [[0, sum], [sum, 0]] : [[sum - 100, 100], [100, sum - 100]];
          return { id: `diag${s}`, x1: mx(a[0]), y1: my(a[1]), x2: mx(b[0]), y2: my(b[1]), stroke: c('slate'), dash: '2 3', opacity: 0.55 };
        });
        const frame: Rule[] = [
          { id: 'mx', x1: mx(0), x2: mx(100), y1: my(0), y2: my(0), stroke: c('slate'), opacity: 0.6 },
          { id: 'my', x1: mx(0), x2: mx(0), y1: my(0), y2: my(100), stroke: c('slate'), opacity: 0.6 },
        ];
        const zoneAt: Array<[number, number, 'middle' | 'end']> = [[14, 4, 'middle'], [62, 4, 'middle'], [98, 4, 'end'], [98, 31, 'end'], [98, 80, 'end']];
        const zones: Label[] = BANDS.map((b, i) => ({
          id: `zone-${b.id}`, x: mx(zoneAt[i][0]), y: my(zoneAt[i][1]), text: b.label, anchor: zoneAt[i][2], size: 11.5,
          weight: b.id === nb.id ? 600 : 400, fill: b.id === nb.id ? c('ink') : c('slate'), halo: c('halo'),
        }));
        const path = READINGS.map((r) => [mx(r.credit), my(r.mood)] as const);
        const steps: Rule[] = path.slice(1).map((pt, i) => ({
          id: `step${i}`, x1: path[i][0], y1: path[i][1], x2: pt[0], y2: pt[1], stroke: ramp((i + 1) / span), width: 1.25,
        }));
        const clock: Rule[] = READINGS.slice(1).map((r, i) => ({
          id: `clock${i}`, x1: hx(t(READINGS[i].date)), x2: hx(t(r.date)), y1: hy(0) + 2, y2: hy(0) + 2, stroke: ramp((i + 1) / span), width: 4,
        }));
        const dots: Dot[] = READINGS.map((r, i) => ({
          id: `m${i}`, cx: path[i][0], cy: path[i][1], r: r === LATEST ? 5 : r === high ? 3.5 : 2,
          fill: ramp(i / span), stroke: r === LATEST || r === high ? c('halo') : undefined, strokeWidth: 1.5, hit: 7,
          label: `${day(r.date)}: ${r.verdict.label}, score ${n0(r.score)}, credit ${n0(r.credit)}, mood ${n0(r.mood)}`, tip: tip(r), keys: [`d${i}`],
        }));
        const ty = my(next.mood);
        const marks = d3.range(Math.ceil(range.lo / 10) * 10, range.hi + 1, 10);
        const track: Rule[] = [
          { id: 'track', x1: mx(lo.credit), x2: mx(hi.credit), y1: ty, y2: ty, stroke: c('ink'), width: 6, opacity: 0.12 },
          ...marks.map((v) => { const w = whatIf(v, next.mood, scenario.ndx); return { id: `tk${v}`, x1: mx(w.credit), x2: mx(w.credit), y1: ty - 5, y2: ty + 5, stroke: c('ink2') }; }),
          { id: 'm-ghost', x1: mx(LATEST.credit), y1: my(LATEST.mood), x2: mx(next.credit), y2: ty, stroke: c('ink'), dash: '3 3', width: 1.5 },
        ];
        const latestBelow = Math.abs(next.credit - LATEST.credit) < 30 && Math.abs(next.mood - LATEST.mood) < 4;
        // Price names on the track, each kept clear of the one before.
        const trackNames: Label[] = [];
        let lastX = -1e9;
        for (const v of priceMarks(range)) {
          const x = mx(whatIf(v, next.mood, scenario.ndx).credit);
          if (x - lastX < 38 || x < mx(0) + 24) continue;
          // Leave room for the latest day's name when it drops below its point onto this row.
          const lx2 = mx(LATEST.credit) - 9;
          if (latestBelow && Math.abs(my(LATEST.mood) + 30 - (ty + 19)) < 16 && x > lx2 - 60 && x < lx2 + 22) continue;
          // Keep clear of the zone names (Sell, Hold, ...) too.
          if (zones.some((z) => { const w = z.text.length * 7 + 6; const zx0 = z.anchor === 'end' ? z.x - w : z.anchor === 'middle' ? z.x - w / 2 : z.x; return Math.abs(z.y - (ty + 19)) < 16 && x + 20 > zx0 && x - 20 < zx0 + w; })) continue;
          trackNames.push({ id: `tn${v}`, x, y: ty + 19, text: `$${v}`, anchor: 'middle', size: 11.5, fill: c('slate'), halo: c('halo') });
          lastX = x;
        }
        const right = next.credit > 62;
        const mapNames: Label[] = [
          { id: 'name-latest', x: mx(LATEST.credit) - 9, y: my(LATEST.mood) + (latestBelow ? 30 : -9), text: day(LATEST.date), anchor: 'end', size: 12, weight: 600, fill: c('series1'), halo: c('halo') },
          { id: 'name-next', x: mx(next.credit) + (right ? -11 : 11), y: ty - 12, text: `${usd(next.close)}: ${n0(next.score)}`, anchor: right ? 'end' : 'start', size: 12, weight: 600, fill: c('ink'), halo: c('halo') },
        ];

        // ---- Score at every next close.
        const px = d3.scaleLinear().domain([range.lo, range.hi]).range([p.x0, p.x1]);
        const py = d3.scaleLinear().domain([0, 100]).range([p.bot, p.top]);
        const pBands: Bar[] = BANDS.filter((b) => b.id !== 'hold').map((b) => ({ id: `pb-${b.id}`, x: p.x0, w: p.x1 - p.x0, y: py(b.to), h: py(b.from) - py(b.to), fill: tint(b.id), opacity: tintO(b.id) }));
        const priceTicks = priceMarks(range);
        const pRules: Rule[] = [
          { id: 'p-close', x1: px(LATEST.close), x2: px(LATEST.close), y1: p.top, y2: p.bot, stroke: c('slate'), dash: '2 3' },
          { id: 'p-pick', x1: px(next.close), x2: px(next.close), y1: py(next.score), y2: p.bot, stroke: c('ink'), opacity: 0.35 },
        ];
        const pNames: Label[] = [
          { id: 'p-close-n', x: px(LATEST.close) + (px(next.close) < px(LATEST.close) ? 5 : -5), y: p.top + 12, text: `${day(LATEST.date)} close`, anchor: px(next.close) < px(LATEST.close) ? 'start' : 'end', size: 11.5, fill: c('slate'), halo: c('halo') },
        ];
        const titles: Label[] = [
          { id: 't-hist', x: ml, y: hTop - 12, text: 'Since July, and the next close', anchor: 'start', size: 11.5, weight: 600, fill: c('ink') },
          { id: 't-mood', x: 0, y: r2 - 12, text: 'Market mood', anchor: 'start', size: 11.5, weight: 600, fill: c('series2') },
          { id: 't-credit', x: mx(100), y: my(0) + 34, text: 'Execution credit', anchor: 'end', size: 11.5, weight: 600, fill: c('series1') },
          { id: 't-price', x: p.x0, y: p.top - 12, text: `Score at each next close, mood ${n0(next.mood)}`, anchor: 'start', size: 11.5, weight: 600, fill: c('ink') },
        ];
        const hit = { fill: 'transparent', style: { touchAction: 'none' as const } };

        return (
          <>
            <Bars data={[...hBands, ...pBands]} />
            <AxisY scale={hy} ticks={[0, ...edges, 100]} format={n0} at={ml} grid={{ to: width - hr }} unit="score" />
            <AxisX scale={hx} ticks={months} format={(v) => new Date(v).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })} at={hy(0)} unit="time" />
            <AxisY scale={my} ticks={quarter} format={n0} at={mx(0)} grid={{ to: mx(100) }} unit="mood" />
            <AxisX scale={mx} ticks={quarter} format={n0} at={my(0)} unit="credit" />
            <AxisY scale={py} ticks={[0, ...edges, 100]} format={n0} at={p.x0} grid={{ to: p.x1 }} unit="score" />
            <AxisX scale={px} ticks={priceTicks} format={(v) => `$${v}`} at={py(0)} unit="price" />
            <Rules data={[...frame, ...diagonals, ...pRules]} />
            <Rules data={[...steps, ...clock]} />
            <Texts data={[...zones, ...titles, ...bandNames, ...pNames]} />
            {series('credit', (r) => r.credit, c('series1'), 1.25)}
            {series('mood', (r) => r.mood, c('series2'), 1.25)}
            {series('was', (r) => r.was.score, c('other'), 1.5)}
            {series('score', (r) => r.score, c('ink'), 2)}
            <Line spec={{ id: 'p-curve', points: curve.map((w) => [px(w.close), py(w.score)] as const), stroke: c('ink'), width: 1.75 }} />
            <Rules data={[...hGhost, ...track]} />
            <Dots data={dots} className="ti-days" />
            <Texts data={[...mapNames, ...trackNames]} />
            <Dots data={scrub} className="spcx-days" />
            <Dots data={[...hGhostDots, { id: 'gm', cx: mx(next.credit), cy: ty, ...ghost }, { id: 'gp', cx: px(next.close), cy: py(next.score), ...ghost }]} className="ti-ghost" />
            <Texts data={[{ id: 'g-name', x: nx - 12, y: Math.max(hTop + 12, Math.min(hBot - 8, hy(next.score) - 12)), text: `${usd(next.close)} → ${n0(next.score)}`, anchor: 'end', size: 12, weight: 600, fill: c('ink'), halo: c('halo') }]} />
            <g className="ti-drag" aria-hidden="true">
              <rect x={nx - 16} width={32} y={hTop} height={hBot - hTop} {...hit} style={{ ...hit.style, cursor: 'ns-resize' }}
                {...dragProps(onPrice, (_x, y) => nearest(curve, (w) => w.score, hy.invert(y), next.close))} />
              <rect x={mx(0)} width={size} y={ty - 14} height={28} {...hit} style={{ ...hit.style, cursor: 'ew-resize' }}
                {...dragProps(onPrice, (x) => nearest(curve, (w) => w.credit, mx.invert(x), next.close))} />
              <rect x={p.x0} width={p.x1 - p.x0} y={p.top} height={p.bot - p.top} {...hit} style={{ ...hit.style, cursor: 'ew-resize' }}
                {...dragProps(onPrice, (x) => px.invert(x))} />
            </g>
          </>
        );
      }}
    </Figure>
  );
}

const fix = (v: number, d: number) => v.toFixed(d);

/** The inputs to execution credit; the first three are averaged, sales is shown alongside. */
const PARTS: Array<{ id: 'position' | 'target' | 'relative' | 'sales'; name: string; mid: string; color: 'series2' | 'series3' | 'series4' | 'series5'; why: string }> = [
  {
    id: 'position', name: 'Analyst targets below the price', mid: 'analyst targets below the price', color: 'series2',
    why: 'The share of analyst targets that sit below the share price, after each target is marked down by how far Wall Street’s targets for the S&P 500 sit above that index. At 50 SpaceX is priced against its targets as the market is against its own. This is a level, not a comparison with SpaceX’s past, so it can read low at a six-month high if the outlook has moved further than the price.',
  },
  {
    id: 'target', name: 'Price against analyst targets', mid: 'price against analyst targets', color: 'series3',
    why: 'The share price divided by the middle analyst target, ranked against every day since the IPO. It shows whether the gap to the targets is wide or narrow by SpaceX’s own record.',
  },
  {
    id: 'relative', name: 'SpaceX against the market', mid: 'SpaceX against the market', color: 'series4',
    why: 'The share price divided by the Nasdaq-100. This takes out the days when everything moves together and leaves the part of the move that is about SpaceX.',
  },
  {
    id: 'sales', name: 'Price against sales', mid: 'price against sales', color: 'series5',
    why: 'The company’s market value divided by four times its latest quarter’s revenue: the price per dollar of sales. When revenue jumps and the price does not follow, this falls.',
  },
];

// Results come out after the close, so the sales rank steps on the next trading day.
const RELEASES = QUARTERS.flatMap((q) => {
  if (!q.released) return [];
  const before = READINGS.filter((r) => r.date <= q.released!).at(-1);
  const after = READINGS.find((r) => r.date > q.released!);
  return before && after ? [{ q, before, after }] : [];
});
const lastRelease = RELEASES.at(-1);
const RANKED = PARTS.filter((p) => p.id !== 'position');
const lowest = RANKED.reduce((a, p) => (LATEST[p.id].rank < LATEST[a.id].rank ? p : a));

/** Each input's percentile rank over time, with their mean. */
export function TuchelParts({ mode }: { mode?: RenderMode }) {
  const partTip = (r: Reading): Tip => ({
    title: `${day(r.date)}, 2026`,
    rows: [
      ...PARTS.map((p) => [p.name, n0(r[p.id].rank)] as [string, string]),
      ['Execution credit', n0(r.credit)],
      ['Close', usd(r.close)],
    ],
  });
  return (
    <Figure
      id="tuchel-parts"
      mode={mode}
      headline={[
        'Execution credit is ', { value: LATEST.credit, format: n0, from: 50 },
        `: ${PARTS.map((p) => `${p.mid} ${n0(LATEST[p.id].rank)}`).join(', ')}`,
      ]}
      dek={`Each input on a 0 to 100 scale, and the mean of the first three. The share of targets below the price is a level; the others are percentile ranks against every trading day since the IPO. Daily, ${day(first.date)} to ${day(LATEST.date)}, 2026.`}
      takeaways={{
        look: `The right-hand end of the lines, ${day(LATEST.date)}: ${PARTS.map((p) => `${p.mid} at ${n0(LATEST[p.id].rank)}`).join(', ')}.`,
        learn: lastRelease
          ? `After ${lastRelease.q.label} results the sales rank went from ${n0(lastRelease.before.sales.rank)} to ${n0(lastRelease.after.sales.rank)} in one day, as revenue came in ${(lastRelease.q.revenue / QUARTERS[QUARTERS.indexOf(lastRelease.q) - 1].revenue).toFixed(1)} times the quarter before.`
          : `The ranks move together most days and part at earnings, when the sales rank steps.`,
        scrutinize: `Each rank compares a day only with the ${READINGS.length + WARMUP} trading days since the IPO, so ${lowest.mid} at ${n0(LATEST[lowest.id].rank)} means low for these months, not cheap in any absolute sense.`,
      }}
      note="The sales rank steps the day after each earnings release, when a new quarter's revenue replaces the last."
      keyItems={[
        { label: 'Execution credit (mean)', color: c('series1'), shape: 'line' },
        ...PARTS.map((p) => ({ label: p.name, color: c(p.color), shape: 'line' as const })),
      ]}
      label={`Line chart of the ${PARTS.length} inputs to execution credit on a 0 to 100 scale from ${day(first.date)} to ${day(LATEST.date)}, 2026, with their mean, which ends at ${n0(LATEST.credit)}.`}
      data={{
        caption: 'Inputs by day',
        columns: ['Date', ...PARTS.map((p) => p.name), 'Execution credit'],
        rows: [...READINGS].reverse().map((r) => [day(r.date), ...PARTS.map((p) => n0(r[p.id].rank)), n0(r.credit)]),
      }}
      height={(w) => (w < 560 ? 240 : 280)}
    >
      {({ width, height }) => {
        const m = { l: 30, r: 12, t: 26, b: 30 };
        const x = d3.scaleLinear().domain([t(first.date), t(LATEST.date)]).range([m.l, width - m.r]);
        const y = d3.scaleLinear().domain([0, 100]).range([height - m.b, m.t]);
        const months = d3.range(0, 12).map((mo) => Date.UTC(2026, mo, 1)).filter((v) => v >= t(first.date) && v <= t(LATEST.date));
        const releases: Rule[] = RELEASES.map(({ q }) => ({
          id: `rel-${q.id}`, x1: x(t(q.released!)), x2: x(t(q.released!)), y1: y(0), y2: y(100), stroke: c('slate'), dash: '2 3', opacity: 0.7,
        }));
        const releaseNames: Label[] = RELEASES.map(({ q }) => ({
          id: `reln-${q.id}`, x: x(t(q.released!)) + 5, y: m.t - 8, text: `${q.label.slice(0, 2)} results`, anchor: 'start', size: 11.5, fill: c('slate'),
        }));
        const scrub: Dot[] = READINGS.map((r, i) => ({
          id: `p${i}`, cx: x(t(r.date)), cy: y(r.credit), r: 3.5, fill: c('series1'), stroke: c('halo'), strokeWidth: 2, hit: 9,
          label: `${day(r.date)}: execution credit ${n0(r.credit)}; ${PARTS.map((p) => `${p.mid} ${n0(r[p.id].rank)}`).join(', ')}`, tip: partTip(r),
        }));
        return (
          <>
            <AxisY scale={y} ticks={[0, 25, 50, 75, 100]} format={n0} at={m.l} grid={{ to: width - m.r }} unit="rank" />
            <AxisX scale={x} ticks={months} format={(v) => new Date(v).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })} at={y(0)} unit="time" />
            <Rules data={[{ id: 'base', x1: m.l, x2: width - m.r, y1: y(0), y2: y(0), stroke: c('slate'), opacity: 0.6 }, ...releases]} />
            <Texts data={releaseNames} />
            {PARTS.map((p) => (
              <Line key={p.id} spec={{ id: p.id, points: READINGS.map((r) => [x(t(r.date)), y(r[p.id].rank)] as const), stroke: c(p.color), width: 1.25 }} />
            ))}
            <Line spec={{ id: 'credit', points: READINGS.map((r) => [x(t(r.date)), y(r.credit)] as const), stroke: c('series1'), width: 2 }} />
            <Dots data={scrub} className="spcx-days" />
          </>
        );
      }}
    </Figure>
  );
}

const PRESETS = [-10, -5, 0, 5, 10];
/** Clamp to the widest range and round to the cent, so Flat is exactly the latest close. */
const snap = (p: number) => Math.min(LIMIT.hi, Math.max(LIMIT.lo, Math.round(p * 100) / 100));
/**
 * The bands past either end of the range at this mood: `from` is where one begins when some price reaches it,
 * looking down to $0.25 and up to five times the latest close, where every analyst target sits below the price.
 */
function pastEnds(s: Scenario): Array<{ label: string; from?: number; above: boolean }> {
  const at = (v: number) => BANDS.indexOf(verdict(whatIf(v, s.next.mood, s.ndx).score));
  const out: Array<{ label: string; from?: number; above: boolean }> = [];
  for (const above of [false, true]) {
    const end = BANDS.indexOf(verdict(s.curve[above ? s.curve.length - 1 : 0].score));
    const band = BANDS[end + (above ? 1 : -1)];
    if (!band) continue;
    const past = (v: number) => (above ? at(v) > end : at(v) < end);
    let near = above ? s.range.hi : s.range.lo;
    let far = above ? BASE * 5 : STEP;
    if (!past(far)) { out.push({ label: band.label, above }); continue; }
    // The score never falls as the price rises, so halve the gap down to one price step.
    while (Math.abs(far - near) > STEP) { const mid = Math.round((near + far) / 2 / STEP) * STEP; if (past(mid)) far = mid; else near = mid; }
    out.push({ label: band.label, from: far, above });
  }
  return out;
}
const signed = (v: number, f: (n: number) => string) => (Math.abs(v) < 0.5 ? '—' : `${v > 0 ? '+' : '−'}${f(Math.abs(v))}`);

/** The next-close controls: a price, a ladder coloured by where each price lands, and the held inputs. */
function WhatIfBar({ s, price, setPrice, mood, setMood, ndxMove, setNdxMove }: {
  s: Scenario; price: number; setPrice: (p: number) => void;
  mood: number; setMood: (m: number) => void; ndxMove: number; setNdxMove: (m: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const { lo, hi } = s.range;
  const at = (p: number) => `${((p - lo) / (hi - lo)) * 100}%`;
  const v = verdict(s.next.score);
  const vs = side({ verdict: v } as Reading);
  const move = price / BASE - 1;
  const held = Math.abs(mood - LATEST.mood) < 0.05 && ndxMove === 0;
  const cuts = cutsOf(s.curve);
  const shownCuts = cuts.filter((cut, i) => i === 0 || cut.p - cuts[i - 1].p > (hi - lo) * 0.14);
  const ends = pastEnds(s);
  const unreached = ends.filter((e) => e.from === undefined).map((e) => e.label.toLowerCase());
  const outside = ends.filter((e) => e.from !== undefined).map((e) => `${e.label.toLowerCase()} ${e.above ? 'from' : 'below'} $${e.from!.toFixed(0)}`);
  const reachNote = [...(unreached.length ? [`No price reaches ${unreached.join(' or ')} at mood ${n0(mood)}`] : []), ...outside].join('; ');
  const commit = () => { if (draft !== null) { const n = parseFloat(draft); if (Number.isFinite(n)) setPrice(snap(n)); setDraft(null); } };
  return (
    <div className="wi" role="group" aria-label="What-if next close">
      <div className="wi-top">
        <label className="wi-px">
          <span className="wi-l">Next close, {day(NEXT)}</span>
          <span className="wi-in">$<input type="number" inputMode="decimal" step="0.01" min={LIMIT.lo} max={LIMIT.hi}
            value={draft ?? price.toFixed(2)} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} /></span>
        </label>
        <p className="wi-out" aria-live="polite">
          <span className="wi-chg">{pct(move)} on {usd(BASE)}, {day(LATEST.date)}</span>
          <span>reads <b className="wi-v" data-side={vs}>{n0(s.next.score)}, {v.label.toLowerCase()}</b></span>
          <span className="wi-sub">credit {n0(s.next.credit)}, mood {n0(s.next.mood)}</span>
        </p>
        <div className="wi-presets">
          {PRESETS.map((k) => {
            const p = snap(BASE * (1 + k / 100));
            return <button key={k} type="button" aria-pressed={Math.abs(p - price) < 0.01} onClick={() => setPrice(p)}>{k === 0 ? 'Flat' : `${k > 0 ? '+' : '−'}${Math.abs(k)}%`}</button>;
          })}
          {ACTUAL && <button type="button" className="wi-actual" aria-pressed={Math.abs(snap(ACTUAL.close) - price) < 0.01} onClick={() => setPrice(snap(ACTUAL.close))}>{day(NEXT)} {ACTUAL.intraday ? `at ${ACTUAL.intraday}` : 'actual'}, {usd(ACTUAL.close)}</button>}
        </div>
      </div>
      <div className="wi-ladder">
        <div className="wi-cuts" aria-hidden="true">
          {shownCuts.map((cut) => <span key={cut.p} style={{ left: at(cut.p) }}>{cut.label} {cut.up ? 'from' : 'below'} ${cut.p.toFixed(0)}</span>)}
        </div>
        <div className="wi-track" aria-hidden="true">
          {s.curve.map((w) => <i key={w.close} data-band={verdict(w.score).id} />)}
          <span className="wi-now" style={{ left: at(BASE) }} />
        </div>
        <input type="range" min={lo} max={hi} step={STEP} value={price} onChange={(e) => { setDraft(null); setPrice(+e.target.value); }}
          aria-label="Next close" aria-valuetext={`${usd(price)}, reads ${n0(s.next.score)}, ${v.label}`} />
        <div className="wi-ticks" aria-hidden="true">
          {priceMarks(s.range).map((p) => <span key={p} data-end={p === hi ? 'hi' : p === lo ? 'lo' : undefined} style={{ left: at(p) }}>${p}</span>)}
        </div>
      </div>
      <div className="wi-assume">
        <label>Market mood <input type="range" min={0} max={100} step={1} value={mood} onChange={(e) => setMood(+e.target.value)} className="wi-mood" /><b>{n0(mood)}{Math.abs(mood - LATEST.mood) < 0.05 ? ', held' : ''}</b></label>
        <label>Nasdaq-100 <input type="range" min={-5} max={5} step={0.5} value={ndxMove} onChange={(e) => setNdxMove(+e.target.value)} className="wi-ndx" /><b>{ndxMove === 0 ? 'flat, held' : `${ndxMove > 0 ? '+' : '−'}${Math.abs(ndxMove)}%`}</b></label>
        {!held && <button type="button" onClick={() => { setMood(LATEST.mood); setNdxMove(0); }}>Hold both at {day(LATEST.date)}</button>}
        {reachNote && <span className="wi-reach">{reachNote.charAt(0).toUpperCase() + reachNote.slice(1)}</span>}
      </div>
    </div>
  );
}

/** What the next close does to each part, and where the bands begin. */
function WhatMoves({ s }: { s: Scenario }) {
  const n = s.next;
  const rows: Array<[string, number, number, boolean?]> = [
    ['Analyst targets below the price', LATEST.position.rank, n.position],
    ['Price against analyst targets', LATEST.target.rank, n.target],
    ['SpaceX against the market', LATEST.relative.rank, n.relative],
    ['Price against sales (not averaged)', LATEST.sales.rank, n.sales],
    ['Execution credit', LATEST.credit, n.credit, true],
    ['Market mood', LATEST.mood, n.mood],
    ['Score', LATEST.score, n.score, true],
  ];
  const cuts = cutsOf(s.curve);
  const top = verdict(s.curve[s.curve.length - 1].score);
  const bottom = verdict(s.curve[0].score);
  const ends = pastEnds(s);
  return (
    <>
      <h3 className="ti-h">What moves at {usd(n.close)}</h3>
      <table className="cov ti-table ti-moves">
        <thead><tr><th scope="col">Part</th><th scope="col">{day(LATEST.date)}</th><th scope="col">{day(NEXT)}, what-if</th><th scope="col">Change</th></tr></thead>
        <tbody>
          {rows.map(([name, a, b, sum]) => (
            <tr key={name} className={sum ? 'ti-sum' : undefined}><th scope="row">{name}</th><td>{n0(a)}</td><td>{n0(b)}</td><td>{signed(b - a, n0)}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="more-note">
        At mood {n0(n.mood)}, a next close between ${s.range.lo} and ${s.range.hi} reads from {n0(s.curve[0].score)} ({bottom.label.toLowerCase()}) to {n0(s.curve[s.curve.length - 1].score)} ({top.label.toLowerCase()})
        {cuts.length ? `; ${cuts.map((c2) => `${c2.label.toLowerCase()} from ${usd(c2.p)}`).join(', ')}` : ''}.
        {ends.map((e) => (e.from !== undefined
          ? ` ${e.label} begins ${e.above ? `above this range, from ${usd(e.from)}` : `below this range, under ${usd(e.from + STEP)}`}.`
          : ` No price reaches ${e.label.toLowerCase()} at this mood, because mood is half the score.`)).join('')}
        {' '}Analyst targets (median ${HELD.median}), the market's target premium ({(HELD.premium * 100).toFixed(1)}%) and {HELD.quarter} revenue are held.
      </p>
    </>
  );
}

/** Analysts' revenue outlook and what price and targets have done since the last results. Shown, not scored. */
function Outlook() {
  const s = SINCE_RESULTS;
  const now = CONSENSUS[CONSENSUS.length - 1];
  const bn = (v: number) => `$${v.toFixed(1)}B`;
  const multiple = (k: (typeof CONSENSUS)[number]) => (closeOn(k.asOf) * SHARES.count) / (k.fy27.mean * 1e9);
  return (
    <>
      <h3 className="ti-h">Revenue outlook</h3>
      <p className="ti-lede">What analysts expect SpaceX to sell, and how that has changed. It is shown for context and is not in the score: only {CONSENSUS.length} dated readings exist, and a jump in expected revenue is not the same as a jump in what the shares are worth.</p>
      <table className="cov ti-table">
        <thead><tr><th scope="col">As of</th><th scope="col">Close</th><th scope="col">2026 revenue, mean estimate</th><th scope="col">2027 revenue, mean estimate</th><th scope="col">Market value ÷ 2027 revenue</th></tr></thead>
        <tbody>
          {[...CONSENSUS].reverse().map((k) => (
            <tr key={k.asOf}><th scope="row">{day(k.asOf)}</th><td>{usd(closeOn(k.asOf))}</td><td>{bn(k.fy26.mean)} ({k.fy26.analysts} analysts)</td><td>{bn(k.fy27.mean)} ({k.fy27.analysts})</td><td>{fix(multiple(k), 1)}×</td></tr>
          ))}
        </tbody>
      </table>
      <p className="more-note">
        Estimates for 2027 run from {bn(now.fy27.low)} to {bn(now.fy27.high)}. Since {s.quarter} results on {day(s.from)}, the close has moved {pct(s.price)} and the median analyst target {pct(s.median)}; {s.raised} targets were raised and {s.cut} cut.
        {now.q1_27 ? ` Management guided first-quarter 2027 revenue to $${Q1_27_GUIDE.low / 1000}–${Q1_27_GUIDE.high / 1000}B; analysts' mean for that quarter is ${bn(now.q1_27.mean)} (${now.q1_27.analysts} analysts).` : ''}
        {' '}Source: <a href={OUTLOOK_SRC.url}>{OUTLOOK_SRC.label}</a>, as the page stood on each date.
      </p>
    </>
  );
}

/** The always-visible reading; opening it shows the figure, the parts, and the record. */
export function TuchelPanel() {
  const r = LATEST;
  const s = side(r);
  const [price, setPrice] = useState(BASE);
  const [mood, setMood] = useState(LATEST.mood);
  const [ndxMove, setNdxMove] = useState(0);
  const ndx = HELD.ndx * (1 + ndxMove / 100);
  const reach = useMemo(() => reachFor(mood, ndx), [mood, ndx]);
  const { lo, hi } = rangeFor(reach, price);
  const curve = useMemo(() => within(reach, { lo, hi }), [reach, lo, hi]);
  const scenario: Scenario = useMemo(() => ({ next: nextAt(price, mood, ndx), curve, ndx, range: { lo, hi } }), [price, mood, ndx, curve, lo, hi]);
  const parts: Array<[string, string, string]> = [
    ['Analyst targets below the price', `${r.position.below} of ${r.target.firms}, each target marked down ${fix(r.position.premium * 100, 1)}%; reads 50 at ${usd(r.position.value)}`, n0(r.position.rank)],
    ['Price against analyst targets', `${fix(r.target.value, 2)} (${usd(r.close)} against $${r.target.median}, ${r.target.firms} firms)`, n0(r.target.rank)],
    ['SpaceX against the market', 'SPCX close ÷ Nasdaq-100 close', n0(r.relative.rank)],
    ['Price against sales (not averaged)', `${fix(r.sales.value, 1)}× (market value ÷ four times ${r.sales.quarter} revenue)`, n0(r.sales.rank)],
  ];
  return (
    <details className="ti">
      <summary>
        <span className="ti-name">Tuchel Indicator</span>
        <span className="ti-read" data-side={s}>
          <span className="ti-verdict">{r.verdict.label}</span>
          <span className="ti-score">{n0(r.score)}</span>
        </span>
        <span className="ti-gauge" role="img" aria-label={`Score ${n0(r.score)} on a scale from 0, strong buy, to 100, strong sell`}>
          <span className="ti-track">
            {BANDS.map((b) => <span key={b.id} style={{ flexGrow: b.to - b.from }} data-on={b.id === r.verdict.id ? s : undefined} />)}
            <span className="ti-pin" style={{ left: `${r.score}%` }} />
          </span>
          <span className="ti-ends"><span>Buy</span><span>Hold</span><span>Sell</span></span>
        </span>
        <span className="ti-axes">
          Execution credit <b>{n0(r.credit)}</b> · Market mood <b>{n0(r.mood)}</b>, {moodName(r.mood)} · as of {day(r.date)} close{LAST.date > r.date ? (nextSession(r.date) >= LAST.date ? `; ${day(LAST.date)} waits on FRED market data` : `; ${day(nextSession(r.date))} to ${day(LAST.date)} wait on FRED market data`) : ''}
        </span>
        <span className="ti-more" aria-hidden="true"><span className="ti-more-open">Details</span><span className="ti-more-close">Close</span></span>
      </summary>
      <div className="ti-body">
        <WhatIfBar s={scenario} price={price} setPrice={(p) => setPrice(snap(p))} mood={mood} setMood={setMood} ndxMove={ndxMove} setNdxMove={setNdxMove} />
        <TuchelIndicator scenario={scenario} onPrice={(p) => setPrice(snap(Math.min(hi, Math.max(lo, p))))} />
        <WhatMoves s={scenario} />

        <h3 className="ti-h">What execution credit measures</h3>
        <p className="ti-lede">How much the market is paying for SpaceX's results, read three ways and averaged. One reading is a level: where the price sits among analyst targets. Two compare today with every other day since the IPO. The sales multiple is shown beside them but not averaged, because it steps down permanently each time revenue jumps.</p>
        <dl className="ti-why">
          {PARTS.map((p) => <div key={p.id}><dt>{p.name}</dt><dd>{p.why}</dd></div>)}
        </dl>
        <p className="more-note">
          The share of targets below the price runs from 0, under every target, to 100, above them all; the market's target premium is <a href={MARKET_SRC.premium.url}>FactSet's weekly figure</a>, {fix(r.position.premium * 100, 1)}% now. The other inputs are ranked from 0, the lowest day since the IPO, to 100, the highest. The three are averaged because each has a blind spot: ranks only know SpaceX's own short record, targets move slowly, and the market comparison ignores the business's own numbers. The formula last changed on Dec 17, 2026, and stays fixed through the next two quarterly reports.
        </p>
        <details className="ti-sub">
          <summary><span className="ti-more"><span className="ti-more-open">Show each input over time</span><span className="ti-more-close">Hide the inputs</span></span></summary>
          <div className="ti-sub-body"><TuchelParts /></div>
        </details>

        <h3 className="ti-h">What is in the reading</h3>
        <table className="cov ti-table">
          <thead><tr><th scope="col">Part</th><th scope="col">Value on {day(r.date)}</th><th scope="col">Reading, 0 to 100</th></tr></thead>
          <tbody>
            {parts.map(([name, value, rank]) => <tr key={name}><th scope="row">{name}</th><td>{value}</td><td>{rank}</td></tr>)}
            <tr className="ti-sum"><th scope="row">Execution credit</th><td>mean of the first three readings</td><td>{n0(r.credit)}</td></tr>
            <tr><th scope="row">Market mood</th><td>CNN Fear &amp; Greed Index, {moodName(r.mood)}; VIX {Number.isFinite(r.vix) ? fix(r.vix, 2) : 'not yet posted'}</td><td>{fix(r.mood, 1)}</td></tr>
            <tr className="ti-sum"><th scope="row">Score</th><td>mean of credit and mood</td><td>{n0(r.score)}</td></tr>
          </tbody>
        </table>

        <Outlook />

        <h3 className="ti-h">What followed each reading</h3>
        <table className="cov ti-table">
          <thead><tr><th scope="col">Reading</th><th scope="col">Score</th><th scope="col">Days</th><th scope="col">Mean move, next {HORIZON} trading days</th><th scope="col">Rose</th></tr></thead>
          <tbody>
            {RECORD.map((b) => (
              <tr key={b.id}>
                <th scope="row">{b.label}</th>
                <td>{b.from}–{b.to}</td>
                <td>{b.days}</td>
                <td>{b.mean === undefined ? '—' : `${pct(b.mean)} (${b.complete} days)`}</td>
                <td>{b.complete ? `${b.rose} of ${b.complete}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="more-note">
          {READINGS.length} trading days is a short record: it holds one low and one high, and neighbouring {HORIZON}-day windows share most of their days, so the day counts overstate the evidence. The run-rate multiple uses {fix(SHARES.count / 1e9, 2)} billion shares ({MARKET_SRC.shares.label.split(',')[0]}, {day(SHARES.asOf)}); the VIX is shown for context and is not in the score.
        </p>
      </div>
    </details>
  );
}
