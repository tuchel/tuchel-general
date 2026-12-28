/**
 * The Tuchel Indicator: how much credit the market gives SpaceX's results, set against the
 * market's own mood. Both run 0–100; the score is their mean, read on CNN's Fear & Greed bands.
 *
 * Execution credit is the mean of three readings:
 *   1. the price's position among analyst targets: the share of targets in force that sit below the
 *      close once each is marked down by the market-wide target premium (FactSet's bottom-up S&P 500
 *      target over the index). 50 means SPCX is priced against its targets as the market is against
 *      its own. This is a level, not a rank against SPCX's past, so it carries the outlook forward;
 *   2. price ÷ the median analyst target in force, as a percentile rank;
 *   3. SPCX ÷ the Nasdaq-100 (the move that is SpaceX's own), as a percentile rank.
 * Each rank is against every trading day since the IPO up to that day, and the position has no
 * window at all, so a past reading never changes when new days arrive.
 * Price ÷ the latest reported quarter's revenue (the run-rate sales multiple) is ranked and shown
 * but not averaged: it steps down for good at each revenue jump, so it acted as a quarter flag
 * that held credit down (method audit, 2026-12-08; see notes/sources.md).
 * Market mood is the CNN Fear & Greed Index as published.
 *
 * The formula is fixed. Do not tune weights, bands, or inputs to past prices.
 * It last changed on Dec 17, 2026, when the position reading was added, and by James's decision that day
 * it is not reopened until the Q4 2026 and Q1 2027 results have both been reported (notes/sources.md).
 */
import { FIRMS, PRICES, QUARTERS } from './data.ts';
import { MARKET, PREMIUM, SHARES } from './sentiment.ts';
import { median } from './targets.ts';

/** Trading days of history a percentile needs before the first reading. */
export const WARMUP = 20;
/** Forward window for the track record, trading days. */
export const HORIZON = 20;

export type VerdictId = 'strong-buy' | 'buy' | 'hold' | 'sell' | 'strong-sell';
/** CNN's bands for its index (under 25, under 45, to 55, to 75, above), applied to the score. */
export const BANDS: Array<{ id: VerdictId; label: string; from: number; to: number }> = [
  { id: 'strong-buy', label: 'Strong buy', from: 0, to: 25 },
  { id: 'buy', label: 'Buy', from: 25, to: 45 },
  { id: 'hold', label: 'Hold', from: 45, to: 55 },
  { id: 'sell', label: 'Sell', from: 55, to: 75 },
  { id: 'strong-sell', label: 'Strong sell', from: 75, to: 100 },
];
const band = (v: number) => (v < 25 ? 0 : v < 45 ? 1 : v <= 55 ? 2 : v <= 75 ? 3 : 4);
export const verdict = (score: number) => BANDS[band(score)];
const MOODS = ['extreme fear', 'fear', 'neutral', 'greed', 'extreme greed'];
export const moodName = (mood: number) => MOODS[band(mood)];

/** Share of the values up to and including the last that sit below it, ties counted half, 0–100. */
function rank(xs: number[]): number {
  const v = xs[xs.length - 1];
  let below = 0;
  let equal = 0;
  for (const x of xs) { if (x < v) below++; else if (x === v) equal++; }
  return (100 * (below + equal / 2)) / xs.length;
}

/** The latest quarter whose results were public before a day's close; Q1 2026 was in the S-1. */
function reported(date: string) {
  const out = QUARTERS.filter((q) => q.released && q.released < date).at(-1);
  return out ?? QUARTERS.filter((q) => !q.released).at(-1)!;
}

function targets(date: string) {
  return FIRMS.flatMap((f) => {
    const p = f.points.filter((x) => x.date <= date).at(-1);
    return p ? [p.target] : [];
  });
}

/** Share of targets below `close` once each is divided by 1 + premium; ties count half. 0–100. */
function position(close: number, ts: number[], premium: number): number {
  const v = close * (1 + premium);
  let below = 0;
  let equal = 0;
  for (const x of ts) { if (x < v) below++; else if (x === v) equal++; }
  return (100 * (below + equal / 2)) / ts.length;
}
/** The market-wide target premium in force on a day: the latest weekly figure dated on or before it. */
const premiumOn = (date: string) => PREMIUM.filter((w) => w.date <= date).at(-1)?.premium;

export type Part = { value: number; rank: number };
export type Reading = {
  date: string;
  close: number;
  credit: number;
  mood: number;
  score: number;
  verdict: (typeof BANDS)[number];
  /** The score under the two-rank credit in use before the position reading was added. */
  was: { credit: number; score: number };
  /** Position among targets: `value` is the price at which it would read 50; `premium` the market's. */
  position: Part & { premium: number; below: number };
  /** Price ÷ median target; SPCX ÷ Nasdaq-100; market value ÷ (latest quarter × 4). */
  target: Part & { median: number; firms: number };
  relative: Part;
  sales: Part & { quarter: string };
  vix: number;
  /** Change in the close over the next HORIZON trading days, once they exist. */
  forward?: number;
};

const market = new Map(MARKET.map((m) => [m.date, m]));
// Only days with every input take part, so a late market row never shifts earlier ranks.
const days = PRICES.filter((p) => !p.intraday && market.has(p.date)).map((p) => {
  const m = market.get(p.date)!;
  const ts = targets(p.date);
  const q = reported(p.date);
  const med = ts.length ? median(ts) : NaN;
  return { ...p, m, ts, med, firms: ts.length, q, premium: premiumOn(p.date), toTarget: p.close / med, rel: p.close / m.ndx, perSales: p.close / q.revenue };
}).filter((d) => Number.isFinite(d.toTarget));

export const READINGS: Reading[] = days.flatMap((d, i) => {
  if (i < WARMUP || d.premium === undefined) return [];
  const upTo = days.slice(0, i + 1);
  const target = rank(upTo.map((x) => x.toTarget));
  const relative = rank(upTo.map((x) => x.rel));
  const sales = rank(upTo.map((x) => x.perSales));
  const pos = position(d.close, d.ts, d.premium);
  const credit = (pos + target + relative) / 3;
  const score = (credit + d.m.mood) / 2;
  const was = (target + relative) / 2;
  const later = days[i + HORIZON];
  return [{
    date: d.date, close: d.close, credit, mood: d.m.mood, score, verdict: verdict(score),
    was: { credit: was, score: (was + d.m.mood) / 2 },
    position: { value: d.med / (1 + d.premium), rank: pos, premium: d.premium, below: d.ts.filter((x) => x < d.close * (1 + d.premium!)).length },
    target: { value: d.toTarget, rank: target, median: d.med, firms: d.firms },
    relative: { value: d.rel, rank: relative },
    sales: { value: (d.close * SHARES.count) / (d.q.revenue * 4e6), rank: sales, quarter: d.q.label },
    vix: d.m.vix,
    forward: later ? later.close / d.close - 1 : undefined,
  }];
});

export const LATEST = READINGS[READINGS.length - 1];

/** How the close moved over the HORIZON trading days after each reading, by band. */
export const RECORD = BANDS.map((b) => {
  const all = READINGS.filter((r) => r.verdict.id === b.id);
  const done = all.flatMap((r) => (r.forward === undefined ? [] : [r.forward]));
  return {
    ...b, days: all.length, complete: done.length,
    mean: done.length ? done.reduce((a, v) => a + v, 0) / done.length : undefined,
    rose: done.filter((v) => v > 0).length,
  };
});

/** The latest day's inputs, which a what-if holds unless the reader moves them. */
const lastDay = days[days.length - 1];
export const HELD = { ndx: lastDay.m.ndx, median: lastDay.med, quarter: lastDay.q.label, premium: lastDay.premium! };
const series = { target: days.map((d) => d.toTarget), relative: days.map((d) => d.rel), sales: days.map((d) => d.perSales) };

export type WhatIf = { close: number; position: number; target: number; relative: number; sales: number; credit: number; mood: number; score: number; was: number };
/**
 * A hypothetical next trading day, ranked exactly as a real one would be: against every day so far
 * plus itself. Analyst targets, the market's target premium and the latest quarter's revenue are held; the Nasdaq-100 and the
 * mood are whatever the reader sets. Nothing here changes a past reading.
 */
export function whatIf(close: number, mood: number, ndx: number): WhatIf {
  const target = rank([...series.target, close / lastDay.med]);
  const relative = rank([...series.relative, close / ndx]);
  const sales = rank([...series.sales, close / lastDay.q.revenue]);
  const pos = position(close, lastDay.ts, lastDay.premium!);
  const credit = (pos + target + relative) / 3;
  return { close, position: pos, target, relative, sales, credit, mood, score: (credit + mood) / 2, was: ((target + relative) / 2 + mood) / 2 };
}

/** US exchange full-day holidays (NYSE/Nasdaq calendar), from Dec 2026 through 2027. */
const HOLIDAYS = new Set([
  '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18',
  '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
]);

/** The next trading day after a date (weekends and HOLIDAYS skipped), for placing the what-if on the time axis. */
export function nextSession(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const closed = () => d.getUTCDay() === 0 || d.getUTCDay() === 6 || HOLIDAYS.has(d.toISOString().slice(0, 10));
  do d.setUTCDate(d.getUTCDate() + 1); while (closed());
  return d.toISOString().slice(0, 10);
}
