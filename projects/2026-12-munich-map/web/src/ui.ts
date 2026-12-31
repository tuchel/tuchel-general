import { kitAbout, kitName } from './kits'
import { FACETS, money, notes, NOVELTY, SECTORS, UNKNOWN, type Company, type Profile, type Store } from './data'

type Props = Record<string, unknown>
type Child = Node | string | null | false | undefined

/** Builds an element. Text always goes in as text, never as markup. */
export function h(tag: string, props: Props = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener)
    else if (k === 'color') el.style.setProperty('--c', v as string)
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  el.append(...children.filter((c) => c !== null && c !== undefined && c !== false) as (Node | string)[])
  return el
}

/** Replaces an element's contents, skipping empty children. */
const fill = (el: Element, ...children: Child[]) =>
  el.replaceChildren(...(children.filter((c) => c !== null && c !== undefined && c !== false) as (Node | string)[]))

const link = (url: string, label: string) => h('a', { href: url, target: '_blank', rel: 'noopener' }, label)
const color = (c: Company) => SECTORS[c.sector][1]
const month = (d: string) =>
  d.length === 4 ? d : new Date(`${d}-15`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
const where = (c: Company) => (c.nowhere ? 'Address not confirmed yet, so it is not on the map.' : c.district ? `${c.district}, placed by district` : `${c.address}${c.approximate ? ', position approximate' : ''}`)

export type Light = 'now' | 'day' | 'night'
export type Actions = {
  open: (c: Company | null) => void
  light: (l: Light) => void
  zoom: (factor: number) => void
  home: () => void
  layout: (inset: { left: number; right: number; bottom: number }) => void
}

const LEVELS = { dinner: 'Dinner party', engineer: 'Engineer', investor: 'Investor' } as const
type Level = keyof typeof LEVELS

export class Ui {
  private card = h('div', { class: 'card', hidden: true })
  private panel = h('aside', { class: 'profile', hidden: true, 'aria-label': 'Company profile' })
  private filters = h('aside', { class: 'filters', hidden: true, 'aria-label': 'Filters' })
  private list = h('section', { class: 'list', hidden: true, 'aria-label': 'All companies' })
  private legend = h('div', { class: 'legend', role: 'group', 'aria-label': 'Sectors' })
  private status = h('button', { class: 'status', onclick: () => this.store.clear() })
  private results = h('ul', { class: 'results', hidden: true, id: 'results', role: 'listbox', 'aria-label': 'Search results' })
  private input = h('input', {
    type: 'search', placeholder: innerWidth < 760 ? 'Search companies' : 'Search companies, places, products', 'aria-label': 'Search', autocomplete: 'off',
    role: 'combobox', 'aria-controls': 'results', 'aria-expanded': 'false',
  }) as HTMLInputElement
  private lightButton = h('button', { onclick: () => this.nextLight() })
  private filterButton = h('button', { 'aria-expanded': 'false', onclick: () => this.showFilters(this.filters.hidden) }, 'Filters')
  private listButton = h('button', { 'aria-pressed': 'false', onclick: () => this.showList(this.list.hidden) }, 'List')
  private toastBox = h('div', { class: 'toast', role: 'status' })
  private year = h('input', { type: 'range', 'aria-label': 'Show the city as of this year' }) as HTMLInputElement
  private yearLabel = h('output')
  private filterBody = h('div')
  private light: Light = 'now'
  private level: Level = (localStorage.getItem('munich-building:level') as Level) ?? 'dinner'
  private sort: { key: string; up: boolean } = { key: 'score', up: false }
  private cursor = -1
  private opener: Element | null = null
  current: Company | null = null
  private grip = h('button', { class: 'grip', 'aria-label': 'Make the profile taller or shorter', onclick: () => this.stretch(!this.panel.classList.contains('tall')) })

  constructor(root: HTMLElement, private store: Store, private act: Actions) {
    root.append(
      h('header', {},
        h('h1', {}, 'Munich, building'),
        h('div', { class: 'search' }, this.input, this.results),
        h('nav', {}, this.filterButton, this.listButton, this.lightButton),
      ),
      this.status, this.legend,
      h('div', { class: 'zoom' },
        h('button', { 'aria-label': 'Zoom in', onclick: () => act.zoom(0.6) }, '+'),
        h('button', { 'aria-label': 'Zoom out', onclick: () => act.zoom(1.7) }, '−'),
        h('button', { 'aria-label': 'Show the whole city', onclick: () => act.home() }, 'City'),
      ),
      h('p', { class: 'credit' }, '© ', link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors'), ', ', link('https://overturemaps.org', 'Overture Maps Foundation')),
      this.list, this.filters, this.panel, this.card, this.toastBox,
    )
    this.nextLight(true)
    this.wireSearch()
    this.buildFilters()
    this.dragSheet(this.panel, () => this.act.open(null))
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      if (!this.results.hidden) this.closeResults()
      else if (this.current) act.open(null)
      else if (!this.filters.hidden) this.showFilters(false)
      else if (!this.list.hidden) this.showList(false)
    })
    store.onChange(() => this.refresh())
    this.refresh()
  }

  private refresh() {
    const { store } = this
    this.status.hidden = !store.active
    const n = store.matches.size
    this.status.textContent = `${n} of ${store.companies.length} ${store.companies.length === 1 ? 'company' : 'companies'}. Clear filters`
    const sector = FACETS[0]
    const counts = store.counts(sector)
    this.legend.replaceChildren(
      ...sector.options.filter(([k]) => store.companies.some((c) => c.sector === k)).map(([k, label]) =>
        h('button', { color: SECTORS[k as Company['sector']][1], 'aria-pressed': String(!!store.picked.get('sector')?.has(k)), onclick: () => store.toggle('sector', k) }, h('i'), label, h('small', {}, String(counts.get(k) ?? 0))),
      ),
    )
    if (!this.filters.hidden) this.drawFilters()
    if (!this.list.hidden) this.drawList()
  }

  // Filters

  showFilters(open: boolean) {
    this.filters.hidden = !open
    this.filterButton.setAttribute('aria-expanded', String(open))
    if (open) this.drawFilters()
    this.layout()
  }

  /** The slider is built once: redrawing it during a drag would drop the pointer. */
  private buildFilters() {
    const { store, year } = this
    const last = new Date().getFullYear()
    year.min = String(Math.min(...store.companies.map((c) => c.founded ?? last)))
    year.max = year.value = String(last)
    year.addEventListener('input', () => {
      store.year = Number(year.value) === last ? null : Number(year.value)
      store.apply()
    })
    const dated = store.companies.filter((c) => c.founded).length
    fill(this.filters,
      h('div', { class: 'top' }, h('h2', {}, 'Filters'), h('button', { class: 'close', 'aria-label': 'Close filters', onclick: () => this.showFilters(false) }, '×')),
      h('fieldset', { class: 'time' }, h('legend', {}, 'Time machine'), h('div', {}, year, this.yearLabel),
        h('p', {}, `Founding year is known for ${dated} of ${store.companies.length}. The others always stay lit.`)),
      this.filterBody,
    )
  }

  private drawFilters() {
    const { store } = this
    const scroll = this.filters.scrollTop
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.key
    const chip = (facet: string, value: string, label: string, n: number) => {
      const on = !!store.picked.get(facet)?.has(value)
      return h('button', { class: 'chip', 'data-key': `${facet}:${value}`, 'aria-pressed': String(on), disabled: !n && !on, onclick: () => store.toggle(facet, value) }, label, h('small', {}, String(n)))
    }
    const missing: string[] = []
    const groups = FACETS.slice(1).map((f) => {
      if (!store.companies.some((c) => f.get(c) !== undefined)) {
        missing.push(f.label.toLowerCase())
        return null
      }
      const counts = store.counts(f)
      return h('fieldset', {}, h('legend', {}, f.label),
        ...f.options.map(([k, label]) => chip(f.key, k, label, counts.get(k) ?? 0)),
        counts.get(UNKNOWN) || store.picked.get(f.key)?.has(UNKNOWN) ? chip(f.key, UNKNOWN, 'Not known', counts.get(UNKNOWN) ?? 0) : null)
    })
    const last = Number(this.year.max)
    if (this.year !== document.activeElement) this.year.value = String(store.year ?? last)
    this.yearLabel.textContent = store.year ? `Founded by ${store.year}` : 'Today'
    fill(this.filterBody,
      ...groups,
      h('fieldset', {}, h('legend', {}, 'My map'),
        h('button', { class: 'chip', 'data-key': 'mine', 'aria-pressed': String(store.mine), onclick: () => ((store.mine = !store.mine), store.apply()) }, 'Marked by me', h('small', {}, String(Object.keys(notes.all).length)))),
      missing.length ? h('p', { class: 'missing' }, `Not collected yet: ${missing.join(', ')}.`) : null,
      h('button', { class: 'done', 'data-key': 'done', onclick: () => this.showFilters(false) }, `Show ${store.matches.size} ${store.matches.size === 1 ? 'company' : 'companies'}`),
    )
    this.filters.scrollTop = scroll
    if (focus) this.filters.querySelector<HTMLElement>(`[data-key="${CSS.escape(focus)}"]`)?.focus()
  }

  // List

  showList(open: boolean) {
    this.list.hidden = !open
    this.listButton.setAttribute('aria-pressed', String(open))
    if (open) this.drawList()
    this.layout()
  }

  private drawList() {
    const cols: [string, string, (c: Company) => string | number | undefined, (c: Company) => string][] = [
      ['name', 'Company', (c) => c.name.toLowerCase(), (c) => c.name],
      ['sector', 'Sector', (c) => SECTORS[c.sector][0], (c) => SECTORS[c.sector][0]],
      ['area', 'Area', (c) => c.area, (c) => c.area],
      ['team', 'People', (c) => (c.team ? parseInt(c.team) : undefined), (c) => c.teamText ?? ''],
      ['founded', 'Founded', (c) => c.founded, (c) => String(c.founded ?? '')],
      ['raised', 'Raised', (c) => c.raised, (c) => (c.raised === undefined ? '' : money(c.raised))],
      ['stage', 'Stage', (c) => c.stage, (c) => c.stage ?? ''],
    ]
    cols.push(['score', 'Our rating', (c) => c.score, (c) => String(c.score)])
    const by = cols.find(([k]) => k === this.sort.key)![2]
    const rows = [...this.store.matches].sort((a, b) => {
      const [x, y] = [by(a), by(b)]
      if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1 // unknown values always last
      return (x < y ? -1 : x > y ? 1 : 0) * (this.sort.up ? 1 : -1)
    })
    this.list.replaceChildren(
      h('div', { class: 'top' }, h('h2', {}, `${rows.length} ${rows.length === 1 ? 'company' : 'companies'}`), this.store.active && h('button', { class: 'clear', onclick: () => this.store.clear() }, 'Clear filters'), h('button', { class: 'close', 'aria-label': 'Close the list', onclick: () => this.showList(false) }, '×')),
      rows.length
        ? h('table', {},
            h('thead', {}, h('tr', {}, ...cols.map(([k, label]) =>
              h('th', { scope: 'col', 'aria-sort': this.sort.key === k ? (this.sort.up ? 'ascending' : 'descending') : 'none' },
                h('button', { onclick: () => { this.sort = { key: k, up: this.sort.key === k ? !this.sort.up : k !== 'raised' && k !== 'team' && k !== 'score' }; this.drawList() } }, label, this.sort.key === k ? (this.sort.up ? ' ↑' : ' ↓') : '')),
            ))),
            h('tbody', {}, ...rows.map((c) =>
              h('tr', { color: color(c), onclick: () => this.act.open(c) }, ...cols.map(([k, , , show]) =>
                k === 'name'
                  ? h('th', { scope: 'row' }, h('button', { onclick: (e: Event) => (e.stopPropagation(), this.act.open(c)) }, h('i'), c.name), h('span', {}, c.hover))
                  : h('td', { class: k }, show(c)),
              )),
            )))
        : h('p', { class: 'empty' }, 'No company matches these filters. ', h('button', { onclick: () => this.store.clear() }, 'Clear filters')),
    )
  }

  // Search

  private wireSearch() {
    const show = () => {
      const found = this.store.search(this.input.value)
      this.cursor = found.length ? 0 : -1
      const open = !!this.input.value.trim()
      this.results.hidden = !open
      this.input.setAttribute('aria-expanded', String(open))
      this.results.replaceChildren(
        ...(found.length
          ? found.map((c, i) => h('li', { role: 'option', id: `r${i}`, color: color(c), 'aria-selected': String(i === 0), onpointerdown: (e: Event) => (e.preventDefault(), this.choose(c)) }, h('b', {}, c.name), h('span', {}, c.hover)))
          : [h('li', { class: 'empty' }, 'Nothing on the map matches. Try a product, such as “robot”.')]),
      )
      this.input.setAttribute('aria-activedescendant', found.length ? 'r0' : '')
      this.found = found
    }
    this.input.addEventListener('input', show)
    this.input.addEventListener('focus', () => this.input.value && show())
    this.input.addEventListener('blur', () => this.closeResults())
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && this.found[this.cursor]) {
        e.preventDefault() // or the same key press would click the profile's close button, which gets the focus
        this.choose(this.found[this.cursor])
      }
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
      if (!step || !this.found.length) return
      e.preventDefault()
      this.cursor = (this.cursor + step + this.found.length) % this.found.length
      ;[...this.results.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === this.cursor)))
      this.input.setAttribute('aria-activedescendant', `r${this.cursor}`)
    })
  }
  private found: Company[] = []

  private closeResults() {
    this.results.hidden = true
    this.input.setAttribute('aria-expanded', 'false')
  }

  private choose(c: Company) {
    this.input.value = ''
    this.input.blur()
    this.act.open(c)
  }

  // Hover card

  hover(c: Company | null, x: number, y: number) {
    this.card.hidden = !c || c === this.current
    if (!c) return
    const known = [c.founded && `Founded ${c.founded}`, c.raised && `Raised ${money(c.raised)}${c.raisedYear ? `, ${c.raisedYear}` : ''}`].filter(Boolean).join('. ')
    this.card.style.setProperty('--c', color(c))
    this.card.replaceChildren(h('h3', {}, c.name), h('p', {}, c.hover), h('small', {}, c.telling ?? (known ? `${known}.` : SECTORS[c.sector][0])))
    const { offsetWidth: w, offsetHeight: t } = this.card
    this.card.style.left = `${Math.min(innerWidth - w - 12, Math.max(12, x + 18))}px`
    this.card.style.top = `${y + t + 30 > innerHeight ? y - t - 18 : y + 18}px`
  }

  // On phones the profile is a sheet: drag its top edge up for more, down to close it.

  private stretch(tall: boolean) {
    this.panel.classList.toggle('tall', tall)
    if (!tall) this.panel.scrollTop = 0
  }

  private dragSheet(sheet: HTMLElement, close: () => void) {
    let start: { y: number; at: number } | null = null
    let dy = 0
    const finish = () => {
      if (!start) return
      const quick = Math.abs(dy) / Math.max(1, performance.now() - start.at) > 0.5
      start = null
      sheet.style.transform = ''
      sheet.classList.remove('dragging')
      if (Math.abs(dy) < 12) return
      const tall = sheet.classList.contains('tall')
      if (dy < -40 || (quick && dy < 0)) this.stretch(true)
      else if (dy > 90 || (quick && dy > 0)) tall && dy < innerHeight * 0.5 ? this.stretch(false) : close()
    }
    sheet.addEventListener('touchstart', (e) => {
      // Inside a tall sheet a finger scrolls the text, unless it starts at the very top.
      const top = (e.target as HTMLElement).closest('.grip, .kind, h2')
      if (innerWidth >= 760 || e.touches.length > 1 || !(top || (sheet.scrollTop <= 0 && !sheet.classList.contains('tall')))) return
      if ((e.target as HTMLElement).closest('.close, textarea, .tabs, .near')) return
      start = { y: e.touches[0].clientY, at: performance.now() }
      dy = 0
    }, { passive: true })
    sheet.addEventListener('touchmove', (e) => {
      if (!start) return
      dy = e.touches[0].clientY - start.y
      if (Math.abs(dy) < 6) return
      if (e.cancelable) e.preventDefault()
      sheet.classList.add('dragging')
      sheet.style.transform = `translateY(${dy < 0 ? Math.max(-60, dy * 0.5) : dy}px)`
    }, { passive: false })
    sheet.addEventListener('touchend', finish)
    sheet.addEventListener('touchcancel', finish)
  }

  // Profile

  async open(c: Company | null) {
    if (c && !this.current) this.opener = document.activeElement
    this.current = c
    this.card.hidden = true
    this.panel.hidden = !c
    this.stretch(false)
    if (innerWidth < 760 && c) {
      this.showFilters(false)
      this.showList(false)
    }
    this.layout()
    if (!c) {
      ;(this.opener as HTMLElement | null)?.focus?.()
      return
    }
    this.panel.style.setProperty('--c', color(c))
    this.drawProfile(c, null)
    this.panel.scrollTop = 0
    this.panel.querySelector<HTMLElement>('.close')?.focus({ preventScroll: true })
    if (c.depth !== 'scene') return
    try {
      const p = await this.store.profile(c)
      if (this.current === c) this.drawProfile(c, p)
    } catch {
      if (this.current === c) this.panel.querySelector('.levels')?.replaceChildren('The full profile did not load. Check your connection and open it again.')
    }
  }

  private drawProfile(c: Company, p: Profile | null) {
    const links = (p?.links ?? []).filter((l) => l.url !== c.website)
    const cite = (i: number) => h('a', { class: 'cite', href: c.sources[i].url, target: '_blank', rel: 'noopener', 'aria-label': `Source: ${c.sources[i].title}` }, String(i + 1))
    const text = h('p', { class: 'level' })
    const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Explain it at my level' })
    const setLevel = (l: Level) => {
      this.level = l
      localStorage.setItem('munich-building:level', l)
      text.textContent = p!.levels[l]
      ;[...tabs.children].forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.level === l)))
    }
    if (p) {
      tabs.append(...Object.entries(LEVELS).map(([k, label]) => h('button', { 'data-level': k, onclick: () => setLevel(k as Level) }, label)))
      setLevel(this.level in LEVELS ? this.level : 'dinner')
    }
    const known: [string, string][] = []
    const gaps: string[] = []
    if (c.depth === 'light') {
      c.founded ? known.push([String(c.founded), 'founded']) : gaps.push('founding year')
      c.teamText ? known.push([c.teamText, 'people, directory figure']) : gaps.push('team size')
      c.raised ? known.push([money(c.raised), c.raisedYear ? `raised in ${c.raisedYear}` : 'raised, latest known figure']) : gaps.push('funding')
      c.stage ? known.push([c.stage, 'latest stage']) : gaps.push('stage')
    }
    const alike = this.store.similar(c)
    const near = this.store.neighbors(c)
    const note = notes.all[c.id] ?? {}
    const mark = (key: 'follow' | 'visited', label: string) => {
      const b = h('button', { 'aria-pressed': String(!!note[key]) }, label)
      b.addEventListener('click', () => {
        const on = !notes.all[c.id]?.[key]
        notes.set(c.id, { [key]: on })
        b.setAttribute('aria-pressed', String(on))
        this.store.apply()
      })
      return b
    }
    const memo = h('textarea', { rows: 2, placeholder: 'A note to yourself', 'aria-label': `Your note about ${c.name}`, onchange: (e: Event) => (notes.set(c.id, { text: (e.target as HTMLTextAreaElement).value.trim() }), this.store.apply()) }) as HTMLTextAreaElement
    memo.value = note.text ?? ''

    fill(this.panel,
      this.grip,
      h('button', { class: 'close', 'aria-label': 'Close profile', onclick: () => this.act.open(null) }, '×'),
      h('p', { class: 'kind' }, `${SECTORS[c.sector][0]}, ${c.nowhere ? 'address not confirmed' : (c.district ?? c.area)}`),
      h('h2', {}, c.name),
      h('p', { class: 'lead' }, c.hover),
      p && h('dl', { class: 'facts' }, ...p.facts.map((f) => h('div', {}, h('dt', {}, f.value), h('dd', {}, f.label, ' ', cite(f.source))))),
      known.length ? h('dl', { class: 'facts' }, ...known.map(([v, l]) => h('div', {}, h('dt', {}, v), h('dd', {}, l)))) : null,
      c.history && h('p', { class: 'past' }, h('b', {}, 'What happened: '), c.history),
      gaps.length ? h('p', { class: 'fine gaps' }, `Not published or not found yet: ${gaps.join(', ')}.`) : null,
      c.website && h('p', { class: 'links' }, link(c.website, 'Visit the website')),
      h('div', {}, h('h3', {}, 'How new is the technology?'), h('div', { class: 'novelty', role: 'img', 'aria-label': `${c.ratings[0]} out of 5` }, ...[1, 2, 3, 4, 5].map((n) => h('i', { class: n <= c.ratings[0] ? 'on' : undefined }))), h('p', {}, `${NOVELTY[c.ratings[0]]}. `, h('small', {}, 'Our own rating.'))),
      c.depth === 'light' && h('div', {}, h('h3', {}, `The idea behind it: ${kitName(c.kit)!.toLowerCase()}`), h('p', {}, kitAbout(c.kit))),
      c.depth === 'scene' && h('div', { class: 'levels' }, p ? h('h3', {}, 'Explain it at my level') : 'Loading the full profile', p && tabs, p && text),
      p && h('div', { class: 'real' }, h('div', {}, h('h3', {}, 'Real today'), h('p', {}, p.today)), h('div', {}, h('h3', {}, 'Planned'), h('p', {}, p.next))),
      p && h('div', {}, h('h3', {}, 'Milestones'), h('ol', { class: 'timeline' }, ...p.timeline.map((t) => h('li', { class: t.planned ? 'planned' : undefined }, h('time', {}, month(t.date)), h('span', {}, t.text, ' ', cite(t.source)))))),
      alike.length ? h('div', {}, h('h3', {}, 'Same kind of technology'), h('div', { class: 'near' }, ...alike.map((o) => h('button', { color: color(o), onclick: () => this.act.open(o) }, o.name)))) : null,
      near.length && !c.nowhere ? h('div', {}, h('h3', {}, c.district ? 'Also on the map' : 'In the neighborhood'), h('div', { class: 'near' }, ...near.map(([d, o]) =>
        h('button', { color: color(o), onclick: () => this.act.open(o) }, o.name, c.district ? null : h('small', {}, d < 40 ? 'same address' : d < 950 ? `${Math.round(d / 50) * 50} m` : `${(d / 1000).toFixed(1)} km`))))) : null,
      h('div', {}, h('h3', {}, 'Your own map'), h('div', { class: 'mine' }, mark('follow', 'Follow'), mark('visited', 'Visited')), memo, h('p', { class: 'fine' }, 'Saved in this browser only.')),
      links.length ? h('p', { class: 'links' }, ...links.map((l) => link(l.url, l.label))) : null,
      h('footer', {}, h('p', {}, where(c)), h('ol', {}, ...c.sources.map((s) => h('li', {}, link(s.url, s.title)))), h('p', {}, `Last checked ${day(c.checked)}.${c.depth === 'scene' ? ' The scene illustrates what the company makes, not its actual site.' : ' The small model shows the kind of technology, not the company\'s own product.'}`)),
    )
  }

  // Light, layout and messages

  private nextLight(keep = false) {
    const all: Light[] = ['now', 'day', 'night']
    if (!keep) this.light = all[(all.indexOf(this.light) + 1) % 3]
    this.lightButton.textContent = { now: 'Light: Munich now', day: 'Light: day', night: 'Light: night' }[this.light]
    if (!keep) this.act.light(this.light)
  }

  private layout() {
    const small = innerWidth < 760
    document.body.classList.toggle('has-panel', !this.panel.hidden)
    document.body.classList.toggle('has-filters', !this.filters.hidden)
    this.act.layout({
      left: small ? 0 : this.filters.hidden ? 0 : 340,
      right: small || this.panel.hidden ? 0 : 480,
      bottom: small && !this.panel.hidden ? innerHeight * 0.55 - 100 : 0, // the header covers the top 100 px
    })
  }

  toast(text: string) {
    this.toastBox.textContent = text
    this.toastBox.classList.add('on')
    setTimeout(() => this.toastBox.classList.remove('on'), 6000)
  }
}
