/**
 * SPCX source data. Every figure carries the URL it came from; derived numbers
 * say how they were derived. See ../../notes/sources.md for the trail.
 */

import { RESEARCH } from './licensed.ts';

/** `url` is absent for research distributed to a bank's clients rather than published. */
export type Source = { label: string; url?: string };

export const SRC = {
  q2: { label: 'SpaceX Q2 2026 earnings release (8-K exhibit)', url: 'https://www.sec.gov/Archives/edgar/data/0001181412/000162828026052515/earningsreleaseq22608042.htm' },
  s1: { label: 'SpaceX Form S-1', url: 'https://www.sec.gov/Archives/edgar/data/1181412/000162828026036936/spaceexplorationtechnologi.htm' },
  q3: { label: 'SpaceX Q3 2026 earnings release', url: 'https://ir.spacex.com/financials/default.aspx' },
  prices: { label: 'Yahoo Finance, SPCX historical prices', url: 'https://finance.yahoo.com/quote/SPCX/history/' },
  pricesRecent: { label: 'StockAnalysis, SPCX price history', url: 'https://stockanalysis.com/stocks/spcx/history/' },
  ipo: { label: 'NBC News, SpaceX IPO pricing', url: 'https://www.nbcnews.com/business/business-news/spacex-ipo-trading-price-rcna349225' },
  coverage: { label: 'Yahoo Finance, initiations of July 7, 2026', url: 'https://finance.yahoo.com/markets/stocks/article/spacex-stock-drops-below-ipo-opening-price-despite-flood-of-bullish-wall-street-ratings-153809443.html' },
  coverageMs: { label: 'Yahoo Finance, Morgan Stanley and Wells Fargo initiations', url: 'https://finance.yahoo.com/markets/stocks/article/spacex-snags-street-high-300-price-target-from-morgan-stanley-as-rocket-company-enters-nasdaq-100-160316317.html' },
  consensus: { label: 'StockAnalysis, analyst consensus', url: 'https://stockanalysis.com/stocks/spcx/' },
  q3Moves: { label: 'Before It\'s News, post-Q3 target changes, Oct 21, 2026', url: 'https://beforeitsnews.com/motor-junkies/2026/10/spacex-stock-gets-a-slew-of-price-target-boosts-after-bullish-earnings-call-2633454.html' },
  q3MovesKucoin: { label: 'KuCoin News, Wall Street raises SpaceX targets, Oct 21, 2026', url: 'https://www.kucoin.com/news/flash/wall-street-raises-spacex-target-prices-after-q2-earnings-report' },
  gsQ3: { label: 'Investing.com, Goldman Sachs raises SpaceX target to $245, Oct 21, 2026', url: 'https://www.investing.com/news/analyst-ratings/goldman-sachs-raises-spacex-stock-price-target-to-245-on-growth-outlook-93CH-4962792' },
  cantorQ3: { label: 'GuruFocus, Cantor Fitzgerald raises SpaceX target to $345, Oct 21, 2026', url: 'https://www.gurufocus.com/news/9133705/spcx-maintained-by-cantor-fitzgerald-price-target-raised-to-345' },
  close1021: { label: 'StockAnalysis, SPCX quote, Oct 21, 2026 close', url: 'https://stockanalysis.com/stocks/spcx/' },
  bofaQ3: { label: 'Investing.com, BofA raises SpaceX target to $275, Oct 22, 2026', url: 'https://www.investing.com/news/analyst-ratings/bofa-raises-spacex-stock-price-target-to-275-on-launch-growth-93CH-4966106' },
  bernsteinAug: { label: 'KuCoin News, Bernstein raises SpaceX target to $248, Aug 7, 2026', url: 'https://www.kucoin.com/news/flash/bernstein-raises-spacex-target-price-to-248' },
  bernsteinOct: { label: 'ROIC News, Bernstein lifts SpaceX target to $268, Oct 26, 2026', url: 'https://www.roic.ai/news/bernstein-lifts-spacex-price-target-to-268-on-ai-computing-bet-sees-82-upside-10-26-2026' },
  phillipQ3: { label: 'TheStreet, Phillip Securities upgrades SpaceX to Buy, target $250 from $75, Oct 23, 2026', url: 'https://www.thestreet.com/investing/stocks/spacex-phillip-securities-250-upgrade' },
  qualcomm: { label: 'Via Satellite, SpaceX strikes deal with Qualcomm for terrestrial component of Starlink Mobile network, Nov 4, 2026', url: 'https://www.satellitetoday.com/connectivity/2026/11/04/spacex-strikes-deal-with-qualcomm-for-terrestrial-component-of-starlink-mobile-network/' },
  flight15: { label: 'Interesting Engineering, SpaceX Starship 15\'s Super Heavy booster skips tower catch, heads for Gulf splashdown, Nov 13, 2026', url: 'https://interestingengineering.com/space/spacex-starship-15th-flight-booster-catch-skipped' },
  shipCatch: { label: 'Interesting Engineering, SpaceX catches Starship after orbital return in historic first, Nov 14, 2026', url: 'https://interestingengineering.com/space/spacex-starship-ship-42-first-upper-stage-catch' },
  citiNov: { label: 'Investing.com, Citi raises SpaceX stock price target on Starship progress, $280 from $240, Nov 16, 2026', url: 'https://www.investing.com/news/stock-market-news/citi-raises-spacex-stock-price-target-on-starship-progress-93CH-5029136' },
  piperInit: { label: 'Investing.com, Piper cautious on SpaceX, points to near-term headwinds (initiates at Neutral, $156), Jul 16, 2026', url: 'https://ng.investing.com/news/stock-market-news/piper-cautious-on-spacex-points-to-nearterm-headwinds-2603515' },
  piperAug: { label: 'Investing.com, Piper Sandler cuts SpaceX stock price target on lockup concerns, $140 from $156, Aug 5, 2026', url: 'https://www.investing.com/news/analyst-ratings/piper-sandler-cuts-spacex-stock-price-target-on-lockup-concerns-93CH-4836745' },
  piperOct: { label: 'Investing.com, Piper Sandler reiterates Neutral rating on SpaceX stock at $140, Oct 21, 2026', url: 'https://ca.investing.com/news/stock-market-news/piper-sandler-reiterates-neutral-rating-on-spacex-stock-at-140-93CH-4893838' },
  cfraInit: { label: 'Motley Fool, SpaceX earned its first Wall Street sell rating (CFRA, Sell, $115), Jun 12, 2026', url: 'https://www.fool.com/investing/2026/06/16/didnt-take-long-spacex-first-wall-st-sell-rating/' },
  rjInit: { label: 'Motley Fool, Raymond James initiates at Strong Buy with an $800 target (Jul 7), Jul 8, 2026', url: 'https://www.fool.com/investing/2026/07/08/buy-spacex-stock-before-it-soars-435-to-10-trillio/' },
  rjOct: { label: 'Stocktwits, Raymond James reiterates $800 target, Oct 14, 2026', url: 'https://stocktwits.com/news-articles/markets/equity/spacex-ambitious-starship-expansion-plans-see-raymond-james-reiterate-800-price-target/cZxfvFARBq1' },
  wedbushInit: { label: 'Young and the Invested, Wedbush initiates SpaceX at Outperform with a 12-month $190 target, Jul 1, 2026', url: 'https://youngandtheinvested.com/wedbush-spacex-spcx-stock-outperform/' },
  evercoreInit: { label: 'Tech Times, Evercore ISI initiates SpaceX at Outperform, $230, Jul 14, 2026', url: 'https://www.techtimes.com/articles/320503/20260714/spacex-stock-hits-record-low-before-starship-flight-13-evercore-turns-bullish.htm' },
  evercoreOct: { label: 'Stocktwits, Evercore raises SpaceX target to $275 from $230, Oct 16, 2026', url: 'https://stocktwits.com/news-articles/markets/equity/spacex-catalysts-2027-evercore-upside-potential/cZxKduaRBsN' },
  pivotalInit: { label: '24/7 Wall St., Pivotal Research launches SpaceX coverage at Buy, $220, Sep 8, 2026', url: 'https://247wallst.com/investing/2026/09/08/spacex-rises-4-as-pivotal-research-launches-coverage-at-220-intuitive-machines-climbs-5-rocket-lab-gains-3/' },
  jefferiesInit: { label: 'Quantisnow, Jefferies starts SpaceX at Buy with a $210 target (Sheila Kahyaoglu), Nov 23, 2026', url: 'https://www.quantisnow.com/articles/jefferies-starts-spacex-at-buy-210-target-compute-over-half-of-revenue' },
  jefferiesDec: { label: 'Investing.com, Jefferies reiterates Buy on SpaceX stock, cites record Starlink demand, $210, Dec 1, 2026', url: 'https://www.investing.com/news/analyst-ratings/jefferies-reiterates-buy-on-spacex-stock-cites-record-starlink-demand-93CH-5058874' },
  argusAug: { label: 'Yahoo Finance (The Fly), Argus upgrades SpaceX to Buy from Hold, $160 target, Aug 7, 2026', url: 'https://finance.yahoo.com/markets/stocks/articles/spacex-initiation-apple-downgrade-among-133025602.html' },
  bernsteinDec: { label: '24/7 Wall St., Bernstein (Douglas Harned) keeps Outperform and $268 target, Dec 4, 2026', url: 'https://247wallst.com/investing/2026/12/04/bernsteins-douglas-harned-says-spacex-could-double-to-268-today-the-stock-is-down-5-back-below-its-135-ipo-price/' },
  hsbcNov: { label: 'TradingView (Benzinga), analyst actions: HSBC Hold, $150, Nov 20, 2026', url: 'https://www.tradingview.com/news/tradingview:0ea8dbf3599d0:0-jefferies-initiates-coverage-of-spacex-at-buy-sets-price-target-at-210/' },
  crInit: { label: 'TIKR, China Renaissance initiates SpaceX at Buy, $194.20, Nov 5, 2026', url: 'https://www.tikr.com/blog/could-spacex-actually-climb-52-or-is-china-renaissance-totally-wrong' },
  susqInit: { label: 'CoinGape, Susquehanna initiates SpaceX at Neutral, $170, Jun 23, 2026', url: 'https://coingape.com/news/stocks/spacex-stock-gets-neutral-rating-with-170-target-as-shares-fall-below-debut-price/' },
  wolfeInit: { label: 'StreetInsider, Wolfe Research starts SpaceX (SPCX) at Outperform, $175 target (Emilee Deutchman), Jun 12, 2026', url: 'https://www.streetinsider.com/Analyst+Comments/Wolfe+Research+Starts+SpaceX+%28SPCX%29+at+Outperform/26637674.html' },
  cowenDec: { label: 'Coinpedia, TD Cowen\'s Gregory Williams reiterates Buy, 12-month SPCX target $224, Dec 18, 2026', url: 'https://coinpedia.org/news/is-spacex-a-good-stock-to-buy-td-cowen-shares-its-updated-2027-spcx-target/' },
  wellsDec: { label: '24/7 Wall St., Wells Fargo\'s Ken Gawrelski cuts SpaceX target to $240 from $274, keeps Overweight, Dec 14, 2026', url: 'https://247wallst.com/investing/2026/12/14/wells-fargos-ken-gawrelski-just-cut-his-spacex-target-to-240-the-stock-is-up-11-in-a-week-anyway-as-goldman-sachs-sees-trillion-dollar-opportunities/' },
  cfraDec: { label: 'MarketBeat, SpaceX upgraded to Buy at CFRA, $175 target (research note Wednesday Dec 9), Dec 10, 2026', url: 'https://www.marketbeat.com/instant-alerts/analyst-spacex-nasdaq-spcx-upgraded-to-buy-at-cfra-2026-12-10/' },
  bnpInit: { label: 'MarketBeat, SpaceX stock picked up by analysts at BNP Paribas Exane (Underperform, $100), Dec 9, 2026', url: 'https://www.marketbeat.com/instant-alerts/analyst-spacex-nasdaq-spcx-stock-picked-up-by-analysts-at-bnp-paribas-exane-2026-12-09/' },
  lockupEnd: { label: 'TipRanks, Why SpaceX stock is rising ahead of final 180-day lockup expiration today, Dec 8, 2026', url: 'https://www.tipranks.com/news/why-spacex-stock-spcx-is-rising-ahead-of-final-180-day-lockup-expiration-today' },
  macquarieDec: { label: 'Quiver Quantitative, New analyst forecast: SPCX given $265 price target (Macquarie, Paul Golding), Dec 7, 2026', url: 'https://quiverquant.com/news/New+Analyst+Forecast:+$SPCX+Given+$265+Price+Target' },
  flight16: { label: 'SpacePolicyOnline, Starship Flight 16 lifts off, booster returns for a catch, Dec 21, 2026', url: 'https://spacepolicyonline.com/news/starship-flight-16-lifts-off-booster-returns-for-a-catch/' },
  freedomInit: { label: 'price-target.com, Freedom Broker initiates SpaceX at Buy, $220 price target (Lyaysyan Sedova), Dec 21, 2026', url: 'https://price-target.com/2026/12/21/180982/' },
  doubleCatch: { label: 'Yahoo Finance, SpaceX stock pops after unprecedented Starship double catch, Dec 23, 2026', url: 'https://finance.yahoo.com/markets/stocks/article/spacex-stock-pops-after-unprecedented-starship-double-catch-reported-nvidia-chip-plan-172203851.html' },
  stifelDec: { label: 'MarketBeat, SpaceX given new $225.00 price target at Stifel Nicolaus, Dec 23, 2026', url: 'https://www.marketbeat.com/instant-alerts/analyst-spacex-nasdaq-spcx-given-new-22500-price-target-at-stifel-nicolaus-2026-12-23/' },
  bofaDec: { label: 'The Coin Republic, BofA\'s Ronald Epstein reaffirms Buy and $275 on SpaceX, Dec 22, 2026', url: 'https://www.thecoinrepublic.com/2026/12/22/spacex-stock-price-dips-but-analyst-sees-spcx-upside-to-275-heres-all/' },
  ivesDec: { label: 'Yahoo Finance (Proactive Investors), Dan Ives raises SpaceX price target to $250 after Starship breakthrough, Dec 23, 2026', url: 'https://finance.yahoo.com/markets/stocks/articles/dan-ives-raises-spacex-price-135800755.html' },
  dbDec: { label: 'Benzinga, SpaceX stock slips: what\'s going on? (Deutsche Bank\'s Edison Yu, Buy, $250, Wednesday note), Dec 28, 2026', url: 'https://www.benzinga.com/trading-ideas/movers/26/12/64454282/spacex-stock-slips-whats-going-on' },
  cowenDec29: { label: 'Invezz, SpaceX stock is up but Big Short investor is betting against Musk (TD Cowen reiterates Buy, $224), Dec 29, 2026', url: 'https://invezz.com/news/2026/12/29/spacex-stock-is-up-but-big-short-investor-is-betting-against-musk/' },
  teslaTalksEnd: { label: 'TipRanks, Tesla and SpaceX end merger talks in regulatory filings, Dec 7, 2026', url: 'https://www.tipranks.com/news/spacex-stock-spcx-is-falling-in-pre-market-ahead-of-797-6-million-share-unlock-on-dec-8-what-investors-must-know' },
  fccStarmind: { label: 'TechCrunch, FCC approves SpaceX plan to put AI data centers in space, Nov 25, 2026', url: 'https://techcrunch.com/2026/11/25/fcc-approves-spacex-plan-to-put-ai-data-centers-in-space/' },
  cfraNov: { label: 'Motley Fool via Mitrade, CFRA keeps Sell and $115 target, Nov 17, 2026', url: 'https://www.mitrade.com/insights/news/live-news/article-8-2258831-20261117' },
  oppInit: { label: 'Reuters via The Star, Oppenheimer launches first SpaceX coverage at Outperform, $190, Jun 11, 2026', url: 'https://www.thestar.com.my/tech/tech-news/2026/06/11/oppenheimer-launches-wall-street039s-first-coverage-of-spacex-with-bullish-outlook' },
  oppJun: { label: 'Investing.com, Oppenheimer raises SpaceX target to $250 from $190, Jun 18, 2026', url: 'https://ng.investing.com/news/stock-market-news/spacex-stock-target-raised-at-oppenheimer-heres-the-new-12month-forecast-2565697' },
  mbRatings: { label: 'MarketBeat, SPCX analyst ratings history', url: 'https://www.marketbeat.com/stocks/NASDAQ/SPCX/forecast/' },
  xai: { label: 'KraneShares, xAI–SpaceX merger complete, Feb 11, 2026', url: 'https://kraneshares.com/xai-spacex-merger-complete-spacex-ipo-timeline-intact-how-agix-fits-in/' },
  ipoTimeline: { label: 'Wikipedia, Initial public offering of SpaceX', url: 'https://en.wikipedia.org/wiki/Initial_public_offering_of_SpaceX' },
  cursor: { label: 'Gigazine, SpaceX officially completes acquisition of Cursor, Aug 16, 2026', url: 'https://gigazine.net/gsc_news/en/20260816-spacex-officially-closes-cursor-acquisition/' },
  ndx: { label: 'Nasdaq, SpaceX to join the Nasdaq-100 beginning Jul 7, 2026', url: 'https://ir.nasdaq.com/news-releases/news-release-details/space-exploration-technologies-corporation-join-nasdaq-100' },
  call: { label: 'The Motley Fool, SpaceX Q3 2026 earnings call transcript, Oct 20, 2026', url: 'https://www.fool.com/earnings/call-transcripts/2026/10/20/spacex-spcx-q3-2026-earnings-call-transcript/' },
} satisfies Record<string, Source>;

export type Quarter = {
  id: string;
  label: string;
  /** First and last calendar day of the quarter, ISO. */
  start: string;
  end: string;
  /** Results release date, ISO; released after the close. */
  released?: string;
  /** Revenue, $ millions. */
  revenue: number;
  /** Same quarter a year earlier, $ millions. */
  yearAgo?: number;
  /** Segment revenue, $ millions, largest first. */
  segments: Array<[string, number]>;
  /** How the figure follows from filed totals, when no filing states it directly. */
  derived?: string;
  source: Source;
};

// Super Intelligence (SI) is the segment SpaceX reported as Artificial Intelligence (AI) before Q3 2026.
export const QUARTERS: Quarter[] = [
  {
    id: 'q1-25', label: 'Q1 2025', start: '2025-01-01', end: '2025-03-31',
    revenue: 4067, segments: [['Connectivity', 2474], ['Space', 865], ['Super Intelligence', 728]],
    derived: 'Nine months to Sep 30, 2025 less Q2 and Q3 2025.', source: SRC.q3,
  },
  {
    id: 'q2-25', label: 'Q2 2025', start: '2025-04-01', end: '2025-06-30',
    revenue: 4071, segments: [['Connectivity', 2588], ['Space', 746], ['Super Intelligence', 737]],
    source: SRC.q2,
  },
  {
    id: 'q3-25', label: 'Q3 2025', start: '2025-07-01', end: '2025-09-30',
    revenue: 5576, segments: [['Connectivity', 3097], ['Space', 1666], ['Super Intelligence', 813]],
    source: SRC.q3,
  },
  {
    id: 'q4-25', label: 'Q4 2025', start: '2025-10-01', end: '2025-12-31',
    revenue: 4960, segments: [['Connectivity', 3228], ['Super Intelligence', 923], ['Space', 809]],
    derived: 'Full-year 2025 (Form S-1) less nine months to Sep 30, 2025 (Q3 2026 release).', source: SRC.s1,
  },
  {
    id: 'q1-26', label: 'Q1 2026', start: '2026-01-01', end: '2026-03-31',
    revenue: 4694, yearAgo: 4067, segments: [['Connectivity', 3257], ['Super Intelligence', 818], ['Space', 619]],
    source: SRC.s1,
  },
  {
    id: 'q2-26', label: 'Q2 2026', start: '2026-04-01', end: '2026-06-30', released: '2026-08-04',
    revenue: 7814, yearAgo: 4071, segments: [['Connectivity', 4291], ['Super Intelligence', 2561], ['Space', 962]],
    source: SRC.q2,
  },
  {
    id: 'q3-26', label: 'Q3 2026', start: '2026-07-01', end: '2026-09-30', released: '2026-10-20',
    revenue: 14575, yearAgo: 5576, segments: [['Super Intelligence', 7560], ['Connectivity', 5248], ['Space', 1767]],
    source: SRC.q3,
  },
];

/** Q3 2026 revenue from Cursor, acquired Aug 14, 2026 (Q3 2026 release). */
export const CURSOR_Q3 = 608;

export const IPO = { date: '2026-06-12', price: 135, source: SRC.ipo };

/** Key company and market events for the hero chart, oldest first. */
export type KeyEvent = { date: string; title: string; detail: string; source: Source };
export const EVENTS: KeyEvent[] = [
  { date: '2026-02-02', title: 'xAI combined with SpaceX', detail: 'Its AI business is reported as Super Intelligence from Q3 2026.', source: SRC.xai },
  { date: '2026-05-20', title: 'S-1 filed publicly', detail: 'The prospectus gave 2025 revenue of $18.7B.', source: SRC.ipoTimeline },
  { date: '2026-06-12', title: 'First trade on Nasdaq', detail: 'Priced at $135 the evening before.', source: SRC.ipo },
  { date: '2026-06-16', title: 'Cursor deal signed', detail: '$60B, all in SpaceX stock.', source: SRC.cursor },
  { date: '2026-07-07', title: 'Joins the Nasdaq-100', detail: 'The same day banks initiated coverage.', source: SRC.ndx },
  { date: '2026-08-04', title: 'Q2 2026 results', detail: 'First report as a public company.', source: SRC.q2 },
  { date: '2026-08-14', title: 'Cursor acquisition closes', detail: 'Adds $608M to Q3 2026 revenue.', source: SRC.cursor },
  { date: '2026-10-20', title: 'Q3 2026 results', detail: 'Q1 2027 revenue guided to $33–37B on the call.', source: SRC.q3 },
  { date: '2026-11-04', title: 'Qualcomm deal for Starlink Mobile', detail: 'Multiyear; base stations for tens of thousands of US sites from 2027.', source: SRC.qualcomm },
  { date: '2026-11-13', title: 'Starship Flight 15; first ship catch', detail: 'Reached orbit; Ship 42 caught by the tower on Nov 14, a first. Booster lost in the Gulf.', source: SRC.shipCatch },
  { date: '2026-11-25', title: 'FCC clears orbital data centers', detail: 'Conditional approval for Starmind, up to 1 million data-center satellites; first due by 2033.', source: SRC.fccStarmind },
  { date: '2026-12-07', title: 'Tesla merger talks end', detail: 'Both companies said in filings they could not agree terms, including valuation.', source: SRC.teslaTalksEnd },
  { date: '2026-12-08', title: 'Last IPO lockup ends', detail: 'Up to 797.6 million shares became eligible for sale after the close; Musk stays locked until Jun 2027.', source: SRC.lockupEnd },
  { date: '2026-12-21', title: 'Starship Flight 16; full recovery', detail: 'First V3 Super Heavy caught at launch; the ship was caught on Dec 22, the first full recovery of an orbital rocket.', source: SRC.doubleCatch },
];

/** Daily closing price, USD. Jun 12–Oct 15 from Yahoo Finance; Oct 16–20 from StockAnalysis. */
const CLOSES = `
2026-06-12 160.95
2026-06-15 192.50
2026-06-16 211.39
2026-06-17 191.82
2026-06-18 185.00
2026-06-22 154.60
2026-06-23 156.11
2026-06-24 154.54
2026-06-25 153.00
2026-06-26 153.23
2026-06-29 164.19
2026-06-30 170.86
2026-07-01 157.54
2026-07-02 162.00
2026-07-06 160.42
2026-07-07 149.47
2026-07-08 148.30
2026-07-09 152.16
2026-07-10 145.30
2026-07-13 139.14
2026-07-14 136.08
2026-07-15 135.27
2026-07-16 131.11
2026-07-17 123.99
2026-07-20 119.85
2026-07-21 123.54
2026-07-22 115.26
2026-07-23 118.24
2026-07-24 115.07
2026-07-27 113.50
2026-07-28 116.41
2026-07-29 112.55
2026-07-30 112.20
2026-07-31 108.37
2026-08-03 114.53
2026-08-04 125.33
2026-08-05 108.27
2026-08-06 114.92
2026-08-07 133.11
2026-08-10 138.74
2026-08-11 133.29
2026-08-12 146.15
2026-08-13 141.29
2026-08-14 140.00
2026-08-17 146.23
2026-08-18 143.34
2026-08-19 139.65
2026-08-20 134.00
2026-08-21 136.97
2026-08-24 135.00
2026-08-25 137.95
2026-08-26 139.63
2026-08-27 140.87
2026-08-28 141.50
2026-08-31 143.69
2026-09-01 142.23
2026-09-02 140.71
2026-09-03 149.74
2026-09-04 147.95
2026-09-08 153.47
2026-09-09 147.55
2026-09-10 148.18
2026-09-11 151.21
2026-09-14 148.15
2026-09-15 143.49
2026-09-16 150.88
2026-09-17 154.81
2026-09-18 152.71
2026-09-21 151.85
2026-09-22 154.72
2026-09-23 148.36
2026-09-24 148.03
2026-09-25 148.68
2026-09-28 145.47
2026-09-29 149.24
2026-09-30 150.86
2026-10-01 148.07
2026-10-02 158.96
2026-10-05 171.09
2026-10-06 171.92
2026-10-07 167.60
2026-10-08 160.57
2026-10-09 162.57
2026-10-12 163.42
2026-10-13 156.54
2026-10-14 152.16
2026-10-15 148.62
2026-10-16 146.03
2026-10-19 147.96
2026-10-20 147.79
2026-10-21 159.31
2026-10-22 144.75
2026-10-23 147.49
2026-10-26 146.90
2026-10-27 148.58
2026-10-28 145.23
2026-10-29 143.89
2026-10-30 134.72
2026-11-02 136.37
2026-11-03 141.31
2026-11-04 135.92
2026-11-05 123.62
2026-11-06 134.27
2026-11-09 142.07
2026-11-10 143.09
2026-11-11 139.75
2026-11-12 139.94
2026-11-13 139.11
2026-11-16 137.36
2026-11-17 141.70
2026-11-18 143.50
2026-11-19 138.43
2026-11-20 127.79
2026-11-23 133.35
2026-11-24 125.81
2026-11-25 127.44
2026-11-27 133.59
2026-11-30 137.92
2026-12-01 137.50
2026-12-02 139.87
2026-12-03 138.74
2026-12-04 132.01
2026-12-07 128.20
2026-12-08 135.13
2026-12-09 137.98
2026-12-10 139.22
2026-12-11 144.76
2026-12-14 146.95
2026-12-15 149.25
2026-12-16 147.21
2026-12-17 152.41
2026-12-18 154.00
2026-12-21 151.77
2026-12-22 150.35
2026-12-23 154.91
2026-12-24 155.15
2026-12-28 154.47
2026-12-29 154.50
2026-12-30 151.00
`;

/** `intraday` marks a price taken during the session, before the close. */
export type Close = { date: string; close: number; intraday?: string };
export const PRICES: Close[] = [
  ...CLOSES.trim().split('\n').map((l) => {
    const [date, close] = l.split(' ');
    return { date, close: Number(close) };
  }),
  { date: '2026-12-31', close: 149.73, intraday: '11:59 AM ET' },
];

export type TargetPoint = {
  /** The date the target was reported as in force, ISO. */
  date: string;
  target: number;
  source: Source;
  /** When the target was set, if earlier than `date` (a target restated in a later report). */
  set?: string;
  /** The date the target is for, when the firm states it; otherwise 12 months after it was set. */
  horizon?: string;
};
export type Firm = { firm: string; rating: string; points: TargetPoint[] };

const pt = (date: string, target: number, source: Source, more: Pick<TargetPoint, 'set' | 'horizon'> = {}): TargetPoint => ({ date, target, source, ...more });

/**
 * Price targets by firm, oldest first. Oct 20 points are the "prior" targets that
 * post-Q3 reports give for each change, so they are in force before the report;
 * when each was set is not in the sources.
 */
export const FIRMS: Firm[] = [
  { firm: 'J.P. Morgan', rating: 'Overweight', points: RESEARCH.jpm },
  { firm: 'Morgan Stanley', rating: 'Overweight', points: [pt('2026-07-07', 300, SRC.coverageMs), ...RESEARCH.ms] },
  { firm: 'Cantor Fitzgerald', rating: 'Overweight', points: [pt('2026-10-20', 246, SRC.cantorQ3), pt('2026-10-21', 345, SRC.cantorQ3)] },
  { firm: 'Barclays', rating: 'Overweight', points: [pt('2026-10-20', 254, SRC.q3Moves), pt('2026-10-21', 300, SRC.q3Moves)] },
  { firm: 'Wells Fargo', rating: 'Overweight', points: [pt('2026-07-07', 230, SRC.coverageMs), pt('2026-10-20', 214, SRC.q3MovesKucoin), pt('2026-10-21', 274, SRC.q3MovesKucoin), pt('2026-12-14', 240, SRC.wellsDec)] },
  { firm: 'Deutsche Bank', rating: 'Buy', points: [pt('2026-07-07', 255, SRC.coverage), pt('2026-12-23', 250, SRC.dbDec)] },
  { firm: 'Macquarie', rating: 'Outperform', points: [pt('2026-07-07', 250, SRC.coverage), pt('2026-12-07', 265, SRC.macquarieDec)] },
  { firm: 'Clear Street', rating: 'Not stated', points: [pt('2026-10-20', 217, SRC.q3Moves), pt('2026-10-21', 248, SRC.q3Moves)] },
  { firm: 'Goldman Sachs', rating: 'Buy', points: [pt('2026-07-07', 205, SRC.coverage), pt('2026-10-20', 230, SRC.gsQ3), pt('2026-10-21', 245, SRC.gsQ3)] },
  { firm: 'Citi', rating: 'Buy', points: [pt('2026-07-07', 200, SRC.coverageMs), pt('2026-10-20', 200, SRC.q3MovesKucoin), pt('2026-10-21', 240, SRC.q3MovesKucoin), pt('2026-11-16', 280, SRC.citiNov)] },
  { firm: 'Bernstein', rating: 'Outperform', points: [pt('2026-07-07', 239, SRC.coverage), pt('2026-08-07', 248, SRC.bernsteinAug), pt('2026-10-26', 268, SRC.bernsteinOct), pt('2026-12-04', 268, SRC.bernsteinDec)] },
  { firm: 'Bank of America', rating: 'Buy', points: [pt('2026-07-07', 235, SRC.coverage), pt('2026-10-22', 275, SRC.bofaQ3), pt('2026-12-22', 275, SRC.bofaDec)] },
  { firm: 'UBS', rating: 'Buy', points: [pt('2026-07-07', 210, SRC.coverage), pt('2026-10-20', 210, SRC.q3MovesKucoin), pt('2026-10-21', 230, SRC.q3MovesKucoin)] },
  { firm: 'RBC Capital Markets', rating: 'Outperform', points: [pt('2026-07-07', 225, SRC.coverage)] },
  { firm: 'TD Cowen', rating: 'Buy', points: [pt('2026-10-20', 200, SRC.q3Moves), pt('2026-10-21', 224, SRC.q3Moves), pt('2026-12-18', 224, SRC.cowenDec), pt('2026-12-29', 224, SRC.cowenDec29)] },
  { firm: 'Mizuho', rating: 'Outperform', points: [pt('2026-07-07', 200, SRC.coverage), pt('2026-10-21', 205, SRC.gsQ3)] },
  { firm: 'Stifel', rating: 'Buy', points: [pt('2026-10-20', 190, SRC.gsQ3), pt('2026-10-21', 190, SRC.gsQ3), pt('2026-12-23', 225, SRC.stifelDec)] },
  { firm: 'Pivotal Research', rating: 'Buy', points: [pt('2026-09-08', 220, SRC.pivotalInit), pt('2026-10-20', 230, SRC.mbRatings), pt('2026-10-21', 260, SRC.mbRatings)] },
  { firm: 'Needham', rating: 'Buy', points: [pt('2026-10-21', 250, SRC.mbRatings)] },
  { firm: 'Susquehanna', rating: 'Neutral', points: [pt('2026-06-23', 170, SRC.susqInit), pt('2026-10-20', 173, SRC.mbRatings), pt('2026-10-21', 176, SRC.mbRatings)] },
  { firm: 'Oppenheimer', rating: 'Outperform', points: [pt('2026-06-11', 190, SRC.oppInit), pt('2026-06-18', 250, SRC.oppJun), pt('2026-09-02', 280, SRC.mbRatings)] },
  { firm: 'Raymond James', rating: 'Strong Buy', points: [pt('2026-07-07', 800, SRC.rjInit), pt('2026-10-14', 800, SRC.rjOct)] },
  { firm: 'Evercore ISI', rating: 'Outperform', points: [pt('2026-07-14', 230, SRC.evercoreInit), pt('2026-10-16', 275, SRC.evercoreOct)] },
  { firm: 'Wedbush', rating: 'Outperform', points: [pt('2026-07-01', 190, SRC.wedbushInit, { horizon: '2027-07-01' })] },
  { firm: 'Piper Sandler', rating: 'Neutral', points: [pt('2026-07-16', 156, SRC.piperInit), pt('2026-08-05', 140, SRC.piperAug), pt('2026-10-21', 140, SRC.piperOct)] },
  { firm: 'CFRA', rating: 'Buy', points: [pt('2026-06-12', 115, SRC.cfraInit), pt('2026-11-17', 115, SRC.cfraNov), pt('2026-12-09', 175, SRC.cfraDec)] },
  { firm: 'Phillip Securities', rating: 'Buy', points: [pt('2026-10-20', 75, SRC.phillipQ3), pt('2026-10-23', 250, SRC.phillipQ3)] },
  { firm: 'Argus', rating: 'Buy', points: [pt('2026-08-07', 160, SRC.argusAug)] },
  { firm: 'China Renaissance', rating: 'Buy', points: [pt('2026-11-05', 194.2, SRC.crInit)] },
  { firm: 'HSBC', rating: 'Hold', points: [pt('2026-11-20', 150, SRC.hsbcNov)] },
  { firm: 'BNP Paribas Exane', rating: 'Underperform', points: [pt('2026-12-09', 100, SRC.bnpInit)] },
  { firm: 'Yorkville Ives', rating: 'Outperform', points: [pt('2026-12-23', 250, SRC.ivesDec)] },
  { firm: 'Freedom Broker', rating: 'Buy', points: [pt('2026-12-21', 220, SRC.freedomInit)] },
  { firm: 'Wolfe Research', rating: 'Outperform', points: [pt('2026-06-12', 175, SRC.wolfeInit)] },
  { firm: 'Jefferies', rating: 'Buy', points: [pt('2026-11-23', 210, SRC.jefferiesInit, { horizon: '2027-11-23' }), pt('2026-12-01', 210, SRC.jefferiesDec)] },
];

export type VintageId = 'jul7' | 'oct20' | 'oct21' | 'latest';
export type Vintage = { id: VintageId; date: string; label: string; name: string };

/** The most recent dated target point across all firms. */
const LAST_POINT = FIRMS.flatMap((f) => f.points.map((p) => p.date)).sort().at(-1)!;
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/**
 * Dates at which the set of targets is known: initiations, the day before Q3 results,
 * the day after, and a rolling "latest" once any firm has moved since.
 */
export const VINTAGES: Vintage[] = [
  { id: 'jul7', date: '2026-07-07', label: 'Jul 7', name: 'Initiations' },
  { id: 'oct20', date: '2026-10-20', label: 'Oct 20', name: 'Before Q3 results' },
  { id: 'oct21', date: '2026-10-21', label: 'Oct 21', name: 'After Q3 results' },
  ...(LAST_POINT > '2026-10-21' ? [{ id: 'latest' as const, date: LAST_POINT, label: dayLabel(LAST_POINT), name: 'Latest' }] : []),
];
export const LATEST_VINTAGE = VINTAGES[VINTAGES.length - 1].id;

/** Reported revenue, nine months to Sep 30, 2026, $ millions (Q3 2026 release). */
export const NINE_MONTHS_2026 = 27_083;

/** Full-year 2026 revenue estimates, $ millions. Q4 is the estimate less the nine months reported. */
export const FY26_ESTIMATES = RESEARCH.fy26;

/** Bank research supplied by James; empty in the public build. */
export const NOTES = RESEARCH.sources;

/** Q1 2027 revenue guidance, $ millions: the CFO on the Oct 20, 2026 call. */
export const Q1_27_GUIDE = { low: 33_000, high: 37_000, source: SRC.call };

export const CONSENSUS = { analysts: 38, rating: 'Buy', target: 222.71, asOf: '2026-10-20', source: SRC.consensus };
