/**
 * Analysts' revenue outlook, shown beside the Tuchel Indicator but not scored.
 * Yahoo Finance's analysis page gives the average, low and high revenue estimate for the current
 * and next fiscal year, with no history of its own, so each row is that page as it stood on a date.
 * $ billions. The refresh adds a row when the page's figures change.
 */
import { FIRMS, PRICES, QUARTERS, type Source } from './data.ts';
import { median } from './targets.ts';

export const OUTLOOK_SRC: Source = { label: 'Yahoo Finance, SPCX analyst estimates', url: 'https://finance.yahoo.com/quote/SPCX/analysis/' };

export type Estimate = { mean: number; low: number; high: number; analysts: number };
export type Consensus = { asOf: string; fy26: Estimate; fy27: Estimate; q1_27?: Estimate };

const est = (mean: number, low: number, high: number, analysts: number): Estimate => ({ mean, low, high, analysts });

export const CONSENSUS: Consensus[] = [
  { asOf: '2026-09-22', fy26: est(44.82, 39.14, 51.33, 19), fy27: est(108.31, 59.42, 151.96, 19) },
  { asOf: '2026-10-23', fy26: est(48.56, 40.82, 53.1, 33), fy27: est(177.34, 71.75, 290.06, 34), q1_27: est(33.03, 23.88, 35.66, 13) },
  { asOf: '2026-12-02', fy26: est(49.06, 40.82, 53.1, 38), fy27: est(181.86, 71.75, 290.06, 39), q1_27: est(33.35, 23.88, 36.86, 15) },
];

/** The close on a date, or the last one before it. */
export const closeOn = (date: string) => PRICES.filter((p) => !p.intraday && p.date <= date).at(-1)!.close;

const targetsOn = (date: string) => FIRMS.flatMap((f) => { const p = f.points.filter((x) => x.date <= date).at(-1); return p ? [p.target] : []; });

/** What price and analysts have each done since the latest results, released after that day's close. */
export const SINCE_RESULTS = (() => {
  const q = QUARTERS.filter((x) => x.released).at(-1)!;
  const from = q.released!;
  const last = PRICES.filter((p) => !p.intraday).at(-1)!;
  let raised = 0;
  let cut = 0;
  for (const f of FIRMS) {
    f.points.forEach((p, i) => {
      if (i === 0 || p.date <= from) return;
      if (p.target > f.points[i - 1].target) raised++;
      else if (p.target < f.points[i - 1].target) cut++;
    });
  }
  return {
    quarter: q.label, from, to: last.date,
    price: last.close / closeOn(from) - 1,
    median: median(targetsOn(last.date)) / median(targetsOn(from)) - 1,
    raised, cut,
  };
})();
