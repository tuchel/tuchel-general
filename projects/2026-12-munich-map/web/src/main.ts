import '@fontsource-variable/figtree'
import './style.css'
import { Store, type Company } from './data'
import { darkness, sunHeight } from './light'
import { CityMap, type Hit } from './map'
import { Ui, type Light } from './ui'

const HOME = { x: -1200, y: -700, h: 15_000 }
const root = document.querySelector<HTMLElement>('#ui')!
const store = new Store()

function hash() {
  return store.byId.get(decodeURIComponent(location.hash.replace(/^#\//, ''))) ?? null
}

async function start() {
  await store.load()
  let light: Light = 'now'
  let map: CityMap | null = null
  try {
    map = new CityMap(document.querySelector('#map')!, document.querySelector('#labels')!, store)
  } catch (e) {
    console.warn(e) // no WebGL: the list carries everything the map does
  }
  const setLight = () => map?.setNight(light === 'now' ? darkness(sunHeight()) : light === 'night' ? 1 : 0)
  const shade = () => {
    setLight()
    document.body.classList.toggle('night', light === 'night' || (light === 'now' && darkness(sunHeight()) > 0.5))
    // Phones color the bars around the page like this.
    document.querySelector('meta[name=theme-color]')!.setAttribute('content', document.body.classList.contains('night') ? '#12304a' : '#d3e8f2')
  }
  const go = (c: Company | null) => {
    const next = c ? `#/${c.id}` : location.pathname + location.search
    if (hash() !== c) history.pushState(null, '', next)
    show(c, true)
  }
  const show = (c: Company | null, fly: boolean) => {
    void ui.open(c)
    if (!map) return
    map.selected = c
    if (c && fly) map.flyTo(c)
    map.touch()
  }
  const ui: Ui = new Ui(root, store, {
    open: go,
    light: (l) => {
      light = l
      shade()
    },
    zoom: (f) => map?.zoomTo(f),
    home: () => map?.fly(HOME.x, HOME.y, HOME.h),
    layout: (inset) => {
      if (!map) return
      map.inset = inset
      map.touch() // labels move out from under a menu or sheet that opened
    },
  })
  shade()
  setInterval(shade, 60_000)
  addEventListener('popstate', () => show(hash(), true))
  addEventListener('hashchange', () => hash() !== ui.current && show(hash(), true))

  if (!map) {
    document.body.classList.add('no-map')
    ui.showList(true)
    ui.toast('This browser cannot draw the 3D map, so here is the list.')
  } else {
    map.onHover = (hit: Hit, x, y) => ui.hover(hit === 'dog' ? null : hit, x, y)
    map.onPick = (hit) => {
      if (hit === 'dog') ui.toast('You found the dachshund. It moves to a new spot every Monday.')
      else if (hit || ui.current) go(hit)
    }
    map.covers = () => [...root.querySelectorAll('header, .legend, .zoom, .filters, .list, .profile, .status, .menu')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect())
    map.onArea = (a) => map!.fly(a.at[0], a.at[1], 3600)
    await map.city.load()
  }

  const first = hash()
  if (first) show(first, true)
  else if (map && !localStorage.getItem('munich-building:seen')) map.arrive()
  localStorage.setItem('munich-building:seen', '1')
  document.body.classList.add('ready')
  if (import.meta.env.DEV) Object.assign(window, { map, store })
}

start().catch((e) => {
  console.error(e)
  root.textContent = 'The map did not load. Check your connection and reload the page.'
})
