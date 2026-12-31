export type Company = {
  id: string
  name: string
  sector: Sector
  depth: 'scene' | 'light'
  hover: string
  sign?: string
  telling?: string
  address?: string
  district?: string
  approximate?: boolean
  area: string
  /** Meters east and north of Marienplatz. Means nothing when `nowhere` is set. */
  xy: [number, number]
  nowhere?: boolean // no confirmed address, so it is in the list and search but not on the map
  kit: string // which model of the shared kit it shows
  score: number
  ratings: [tech: number, momentum: number, picture: number, roots: number]
  website?: string
  teamText?: string
  plot?: [number, number]
  founded?: number
  team?: string
  raised?: number // millions of euros
  raisedYear?: number
  stage?: string
  history?: string // insolvency or change of owner, one or two sentences
  hiring?: boolean
  revenue?: string // millions of euros
  sources: { title: string; url: string }[]
  checked: string
}

export type Profile = {
  levels: { dinner: string; engineer: string; investor: string }
  facts: { value: string; label: string; source: number }[]
  timeline: { date: string; text: string; source: number; planned?: boolean }[]
  links?: { label: string; url: string }[]
  today: string
  next: string
}

export type Area = { name: string; at: [number, number] }

export const SECTORS = {
  robotics: ['Robotics', '#0b74b8'],
  space: ['Space and flight', '#d6447c'],
  mobility: ['Mobility', '#e0592a'],
  fusion: ['Fusion', '#7a5bb0'],
  quantum: ['Quantum', '#9a7fd1'],
  climate: ['Energy and climate', '#2f9e5b'],
  life: ['Health and biology', '#12968f'],
  food: ['Food', '#8a9a1f'],
  software: ['Software', '#f28c28'],
  finance: ['Finance', '#b98a00'],
  consumer: ['Consumer', '#d9728f'],
  defense: ['Defense', '#5d6f86'],
} as const
export type Sector = keyof typeof SECTORS

export const money = (m: number) => (m >= 1000 ? `€${+(m / 1000).toFixed(1)} billion` : `€${+m.toFixed(1)} million`)

/** Our own rating of how new a company's technology is. The scale is written down in README.md. */
export const NOVELTY = ['Not rated', 'Standard technology, well used', 'A new mix of known technology', 'Strong technology of its own', 'A new approach or rare science', 'Could be a world first']

export type Facet = { key: string; label: string; options: [string, string][]; get: (c: Company) => string | undefined }

const band = (v: number | undefined, edges: [number, string][]) => (v === undefined ? undefined : edges.find(([max]) => v < max)![1])

const STAGES: [RegExp, string][] = [
  [/acquired/i, 'acquired'],
  [/pre-seed|seed|early|pre-series/i, 'seed'],
  [/series a/i, 'a'],
  [/series b/i, 'b'],
  [/series|growth|stock/i, 'c'],
  [/./, 'other'],
]

export const FACETS: Facet[] = [
  { key: 'sector', label: 'Sector', options: Object.entries(SECTORS).map(([k, [label]]) => [k, label]), get: (c) => c.sector },
  {
    key: 'novelty',
    label: 'How new the technology is, our rating',
    options: [5, 4, 3, 2, 1].map((n) => [String(n), NOVELTY[n]]),
    get: (c) => String(c.ratings[0]),
  },
  {
    key: 'raised',
    label: 'Money raised, latest known figure',
    options: [['s', 'Under €5M'], ['m', '€5M to €20M'], ['l', '€20M to €100M'], ['xl', '€100M or more']],
    get: (c) => band(c.raised, [[5, 's'], [20, 'm'], [100, 'l'], [Infinity, 'xl']]),
  },
  {
    key: 'stage',
    label: 'Stage',
    options: [['seed', 'Early or seed'], ['a', 'Series A'], ['b', 'Series B'], ['c', 'Series C, growth or listed'], ['acquired', 'Acquired'], ['other', 'Loans and other funding']],
    get: (c) => STAGES.find(([re]) => re.test(c.stage ?? ''))?.[1],
  },
  {
    key: 'team',
    label: 'Team size',
    options: [['1-10', '1 to 10'], ['11-50', '11 to 50'], ['51-250', '51 to 250'], ['251-1000', '251 to 1,000'], ['1000+', 'Over 1,000']],
    get: (c) => c.team,
  },
  {
    key: 'revenue',
    label: 'Yearly revenue',
    options: [['under 1', 'Under €1M'], ['1-10', '€1M to €10M'], ['10-50', '€10M to €50M'], ['50+', '€50M or more']],
    get: (c) => c.revenue,
  },
  { key: 'hiring', label: 'Jobs', options: [['yes', 'Hiring now'], ['no', 'No open jobs']], get: (c) => (c.hiring === undefined ? undefined : c.hiring ? 'yes' : 'no') },
  {
    key: 'founded',
    label: 'Founded',
    options: [['2010', 'Before 2015'], ['2015', '2015 to 2019'], ['2020', '2020 to 2022'], ['2023', '2023 or later']],
    get: (c) => band(c.founded, [[2015, '2010'], [2020, '2015'], [2023, '2020'], [Infinity, '2023']]),
  },
]

export const UNKNOWN = '?'

export class Store {
  companies: Company[] = []
  areas: Area[] = []
  byId = new Map<string, Company>()
  picked = new Map<string, Set<string>>()
  mine = false
  year: number | null = null
  matches = new Set<Company>()
  private listeners: (() => void)[] = []

  async load() {
    const data = (await (await fetch(`${import.meta.env.BASE_URL}data/index.json`)).json()) as { areas: Area[]; companies: Company[] }
    this.areas = data.areas
    this.companies = data.companies
    for (const c of this.companies) if (!c.xy) Object.assign(c, { nowhere: true, xy: [0, 0] })
    if (import.meta.env.DEV) this.stress(Number(new URLSearchParams(location.search).get('stress')))
    this.companies.sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name))
    for (const c of this.companies) this.byId.set(c.id, c)
    this.apply()
  }

  /** Development only: pads the map with invented companies to test it at full size. */
  private stress(n: number) {
    const keys = Object.keys(SECTORS) as Sector[]
    for (let i = 0; i < n; i++) {
      const mix = (k: number) => Math.abs(Math.sin(i * k) * 9137.5) % 1
      const base = this.areas[Math.floor(mix(12.9) * this.areas.length)]
      const r = 200 + mix(78.2) * 1700
      const a = mix(37.7) * Math.PI * 2
      this.companies.push({
        id: `test-${i}`, name: `Test ${i}`, sector: keys[i % keys.length], depth: 'light', hover: 'Invented entry for testing the map at full size.',
        address: 'Teststraße 1', kit: this.companies[i % this.companies.length].kit, score: 0, ratings: [1, 1, 1, 1], area: base.name, xy: [Math.round(base.at[0] + r * Math.cos(a)), Math.round(base.at[1] + r * Math.sin(a))],
        ...(i % 3 ? { founded: 2006 + (i % 21) } : {}), ...(i % 2 ? { raised: (i * 37) % 160 } : {}), sources: [], checked: '2026-12-30',
      })
    }
  }

  profile = async (c: Company) => (await (await fetch(`${import.meta.env.BASE_URL}data/profiles/${c.id}.json`)).json()) as Profile

  onChange(f: () => void) {
    this.listeners.push(f)
  }

  get active() {
    return this.mine || this.year !== null || [...this.picked.values()].some((s) => s.size)
  }

  toggle(key: string, value: string) {
    const s = this.picked.get(key) ?? new Set()
    if (!s.delete(value)) s.add(value)
    this.picked.set(key, s)
    this.apply()
  }

  clear() {
    this.picked.clear()
    this.mine = false
    this.year = null
    this.apply()
  }

  private passes(c: Company, skip?: string) {
    if (this.mine && !notes.has(c.id)) return false
    // A company without a founding year stays visible, so a gap in the data never hides it.
    if (this.year !== null && c.founded !== undefined && c.founded > this.year) return false
    return FACETS.every((f) => {
      const s = this.picked.get(f.key)
      return f.key === skip || !s?.size || s.has(f.get(c) ?? UNKNOWN)
    })
  }

  /** How many companies each choice in a facet would show, given every other filter. */
  counts(f: Facet) {
    const n = new Map<string, number>()
    for (const c of this.companies) if (this.passes(c, f.key)) n.set(f.get(c) ?? UNKNOWN, (n.get(f.get(c) ?? UNKNOWN) ?? 0) + 1)
    return n
  }

  apply() {
    this.matches = new Set(this.companies.filter((c) => this.passes(c)))
    this.listeners.forEach((f) => f())
  }

  search(text: string) {
    const q = fold(text)
    if (!q) return []
    const rank = (c: Company) => {
      const n = fold(c.name)
      if (n.startsWith(q)) return 0
      if (n.includes(q)) return 1
      if (fold(`${c.hover} ${SECTORS[c.sector][0]} ${c.area} ${c.address ?? c.district}`).includes(q)) return 2
      return 9
    }
    return this.companies.map((c) => [rank(c), c] as const).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).slice(0, 8).map(([, c]) => c)
  }

  neighbors(c: Company) {
    return this.companies
      .filter((o) => o !== c && !o.district && !o.nowhere)
      .map((o) => [Math.hypot(o.xy[0] - c.xy[0], o.xy[1] - c.xy[1]), o] as const)
      .sort((a, b) => a[0] - b[0])
      .slice(0, 4)
  }

  /** Others with the same kind of technology, highest score first. */
  similar(c: Company) {
    return this.companies.filter((o) => o !== c && o.kit === c.kit).slice(0, 5)
  }
}

const fold = (s: string) => s.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

/** Which companies earn a sign first when there is not room for all of them. */
export const weight = (c: Company) => c.score + (c.depth === 'scene' ? 15 : 0)

type Note = { follow?: boolean; visited?: boolean; text?: string }
const KEY = 'munich-building:notes'

/** The visitor's own marks. They never leave the browser. */
export const notes = {
  all: JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Note>,
  has(id: string) {
    return id in this.all
  },
  set(id: string, change: Note) {
    const n = { ...this.all[id], ...change }
    if (n.follow || n.visited || n.text) this.all[id] = n
    else delete this.all[id]
    localStorage.setItem(KEY, JSON.stringify(this.all))
  },
}
