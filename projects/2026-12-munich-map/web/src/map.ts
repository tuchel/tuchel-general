import {
  BoxGeometry, BufferAttribute, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, OrthographicCamera, PCFShadowMap, Scene as World,
  Vector3, WebGLRenderer,
} from 'three'
import { City, YAW } from './city'
import { SECTORS, type Area, type Company, type Store } from './data'
import { paint } from './light'
import { buildScene, dachshund, HALF, hasScene, plotPaint, setSceneNight, type Scene } from './scenes'

const AZIMUTH = (-35 * Math.PI) / 180
const TILT = (38 * Math.PI) / 180
const TOWARD = new Vector3(Math.cos(TILT) * Math.sin(AZIMUTH), Math.sin(TILT), Math.cos(TILT) * Math.cos(AZIMUTH))
const MIN = 260 // closest and farthest view, as meters of map from top to bottom
const MAX = 95_000
const REGION = 9000 // above this height the map names neighborhoods instead of companies
const SIGNS = 1500 // below this height signs also say what the company makes
const SCENES = 6500 // above this height scenes are too small to draw
const FLOOR = 0.55 // height of one stacked light, as a share of its width

type View = { x: number; y: number; h: number }
type Label = { el: HTMLElement; w: number; hgt: number }
export type Hit = Company | 'dog' | null

export class CityMap {
  city: City
  view: View = { x: -1200, y: -700, h: 15_000 }
  onHover: (c: Hit, x: number, y: number) => void = () => {}
  onPick: (c: Hit) => void = () => {}
  onArea: (a: Area) => void = () => {}
  /** Space covered by open panels, in pixels, so that a chosen place is centered in what is left. */
  inset = { left: 0, right: 0, bottom: 0 }
  hot: Company | null = null
  selected: Company | null = null

  /** Screen rectangles of open panels, where labels would be hidden. */
  covers: () => DOMRect[] = () => []

  private world = new World()
  private camera = new OrthographicCamera(-1, 1, 1, -1, 1, 10)
  private gl: WebGLRenderer
  private sun = new DirectionalLight('#fff', 2)
  private sky = new HemisphereLight('#fff', '#8fc3e2', 1.2)
  private scenes: Scene[] = []
  private staged = new Map<Company, Scene>()
  private plotMat = plotPaint()
  private lights: InstancedMesh
  private floors = new Map<Company, number>()
  private order: Company[] = []
  private dog = dachshund()
  private night = 0
  private dirty = true
  private flight: { from: View; to: View; start: number; ms: number; done?: () => void } | null = null
  private labels = new Map<string, Label>()
  private pointers = new Map<number, { x: number; y: number }>()
  private moved = 0
  private screen = new Map<Company, [number, number]>()
  private calm = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(private canvas: HTMLCanvasElement, private overlay: HTMLElement, private store: Store) {
    this.gl = new WebGLRenderer({ canvas, antialias: true })
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = PCFShadowMap
    this.gl.shadowMap.autoUpdate = false
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 1.5
    this.sun.shadow.intensity = 0.55
    this.world.background = new Color()
    this.world.add(this.sun, this.sun.target, this.sky)

    const staged = store.companies.filter((c) => c.depth === 'scene' && hasScene(c.id))
    this.city = new City(staged.map((c) => ({ x: (c.plot ?? c.xy)[0], y: (c.plot ?? c.xy)[1], half: HALF })), () => (this.dirty = true))
    this.world.add(this.city.group)
    const stage = new Group()
    for (const c of staged) {
      const s = buildScene(c, this.plotMat)
      this.scenes.push(s)
      this.staged.set(c, s)
      stage.add(s.group)
    }
    this.world.add(stage, this.dog.group)
    this.placeDog()

    // Companies at one address stack up like the floors of a building.
    const shared = new Map<string, number>()
    for (const c of store.companies) {
      const key = c.xy.join()
      const n = shared.get(key) ?? 0
      this.floors.set(c, n)
      shared.set(key, n + 1)
      this.order.push(c)
    }
    this.order.sort((a, b) => this.depth(b) - this.depth(a) || this.floors.get(a)! - this.floors.get(b)!)
    this.lights = this.makeLights(this.order.length)
    this.world.add(this.lights)

    store.onChange(() => (this.dirty = true))
    new ResizeObserver(() => this.resize()).observe(document.body)
    this.resize()
    this.listen()
    this.setNight(0)
    requestAnimationFrame(this.frame)
  }

  /** Distance from the viewer along the ground; larger is farther away. */
  private depth(c: Company) {
    return -(c.xy[0] * TOWARD.x - c.xy[1] * TOWARD.z)
  }

  private makeLights(n: number) {
    const g = new BoxGeometry(1, FLOOR * 0.86, 1)
    const shade = [0.82, 0.82, 1.12, 0.6, 0.94, 0.6] // one value for each side of the box
    const col = new Float32Array(24 * 3)
    for (let i = 0; i < 24; i++) col.fill(shade[Math.floor(i / 4)], i * 3, i * 3 + 3)
    g.setAttribute('color', new BufferAttribute(col, 3))
    // Drawn over the buildings, from back to front, so that no company hides behind a roof.
    const m = new InstancedMesh(g, new MeshBasicMaterial({ vertexColors: true, depthTest: false }), n)
    m.renderOrder = 50
    m.frustumCulled = false
    return m
  }

  private placeDog() {
    const week = Math.floor((Date.now() / 864e5 + 3) / 7) // weeks that start on Monday
    const near = this.scenes.length ? this.scenes[week % this.scenes.length].company : this.store.companies[0]
    const [x, y] = near.plot ?? near.xy
    const side = week % 4
    const d = HALF + 26
    const a = YAW + (side * Math.PI) / 2
    this.dog.group.position.set(x + Math.cos(a) * d, 1, -y - Math.sin(a) * d)
    this.dog.group.rotation.y = week * 1.3
  }

  setNight(n: number) {
    this.night = n
    this.city.setNight(n)
    setSceneNight(n)
    paint('plot', n, this.plotMat.color)
    paint('sky', n, this.world.background as Color)
    paint('sun', n, this.sun.color)
    this.sun.intensity = 2.05 - n * 0.95
    paint('above', n, this.sky.color)
    paint('below', n, this.sky.groundColor)
    this.sky.intensity = 1.25 - n * 0.25
    this.dirty = true
  }

  private resize() {
    const small = innerWidth < 760
    this.gl.setPixelRatio(Math.min(devicePixelRatio, small ? 2 : 1.75))
    this.gl.setSize(innerWidth, innerHeight, false)
    this.dirty = true
  }

  private place() {
    const { x, y, h } = this.view
    const a = innerWidth / innerHeight
    const d = h * 1.5 + 1500
    const c = this.camera
    c.left = (-h / 2) * a
    c.right = (h / 2) * a
    c.top = h / 2
    c.bottom = -h / 2
    c.near = 1
    c.far = d * 2 + h * 2
    c.position.set(x + TOWARD.x * d, TOWARD.y * d, -y + TOWARD.z * d)
    c.lookAt(x, 0, -y)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    const s = this.sun
    s.target.position.set(x, 0, -y)
    s.position.set(x - 0.5 * d, 0.85 * d, -y + 0.17 * d)
    s.castShadow = h < SCENES
    const k = h * Math.max(0.75, a * 0.62)
    Object.assign(s.shadow.camera, { left: -k, right: k, top: k, bottom: -k, near: 1, far: d * 2.4 })
    s.shadow.camera.updateProjectionMatrix()
  }

  /** The point on the ground under a pixel. */
  private ground(px: number, py: number) {
    const v = new Vector3((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, -1).unproject(this.camera)
    const t = v.y / TOWARD.y
    return { x: v.x - TOWARD.x * t, y: -(v.z - TOWARD.z * t) }
  }

  private clamp(v: View) {
    v.h = Math.min(MAX, Math.max(MIN, v.h))
    v.x = Math.min(42_000, Math.max(-46_000, v.x))
    v.y = Math.min(34_000, Math.max(-46_000, v.y))
  }

  /** Redraws after a change from outside, such as a new selection. */
  touch() {
    this.dirty = true
  }

  zoom(factor: number, px = innerWidth / 2, py = innerHeight / 2) {
    this.flight = null
    const before = this.ground(px, py)
    this.view.h *= factor
    this.clamp(this.view)
    this.place()
    const after = this.ground(px, py)
    this.view.x += before.x - after.x
    this.view.y += before.y - after.y
    this.clamp(this.view)
    this.dirty = true
  }

  fly(x: number, y: number, h: number, ms = 1400, done?: () => void) {
    const pixel = h / innerHeight
    const right = ((this.inset.right - this.inset.left) / 2) * pixel
    const up = (-this.inset.bottom / 2) * pixel
    const to = {
      x: x + Math.cos(AZIMUTH) * right + (-Math.sin(AZIMUTH) * up) / Math.sin(TILT),
      y: y + Math.sin(AZIMUTH) * right + (Math.cos(AZIMUTH) * up) / Math.sin(TILT),
      h,
    }
    this.clamp(to)
    this.flight = { from: { ...this.view }, to, start: performance.now(), ms: this.calm.matches ? 0 : ms, done }
    this.dirty = true
  }

  flyTo(c: Company) {
    const [x, y] = this.staged.has(c) ? (c.plot ?? c.xy) : c.xy
    this.fly(x, y, c.district ? 4200 : this.staged.has(c) ? (innerWidth < 760 ? 820 : 560) : 900)
  }

  /** The first visit comes in from the Alps, over the lakes. */
  arrive() {
    if (this.calm.matches) return
    this.view = { x: -14_000, y: -43_000, h: 26_000 }
    this.fly(-1200, -700, 15_000, 5200)
  }

  private listen() {
    const c = this.canvas
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pointers.size === 1) this.moved = 0
      this.flight = null
    })
    c.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId)
      if (!p) {
        if (e.pointerType === 'mouse') this.hover(e.clientX, e.clientY)
        return
      }
      const before = [...this.pointers.values()]
      const [ax, ay] = middle(before)
      const spread = gap(before)
      this.moved += Math.hypot(e.clientX - p.x, e.clientY - p.y)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const after = [...this.pointers.values()]
      const [bx, by] = middle(after)
      if (this.moved < 5) return
      this.place()
      const g0 = this.ground(ax, ay)
      const g1 = this.ground(bx, by)
      this.view.x += g0.x - g1.x
      this.view.y += g0.y - g1.y
      this.clamp(this.view)
      this.place()
      if (spread && gap(after)) this.zoom(spread / gap(after), bx, by)
      this.dirty = true
    })
    const up = (e: PointerEvent) => {
      const was = this.pointers.delete(e.pointerId)
      if (was && e.type === 'pointerup' && !this.pointers.size && this.moved < 5) {
        const hit = this.hit(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 24)
        this.onPick(hit)
      }
    }
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('pointerleave', () => this.setHot(null, 0, 0))
    c.addEventListener('wheel', (e) => {
      e.preventDefault()
      const step = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY
      this.zoom(Math.exp(Math.max(-120, Math.min(120, step)) * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY)
    }, { passive: false })
  }

  private hover(px: number, py: number) {
    const hit = this.hit(px, py, 12)
    this.canvas.style.cursor = hit ? 'pointer' : 'grab'
    this.setHot(hit, px, py)
  }

  setHot(hit: Hit, px: number, py: number) {
    const c = hit === 'dog' ? null : hit
    if (c !== this.hot) this.dirty = true
    this.hot = c
    this.onHover(hit, px, py)
  }

  private hit(px: number, py: number, reach: number): Hit {
    let best: Company | null = null
    let near = reach
    for (const [c, [x, y]] of this.screen) {
      if (this.store.active && !this.store.matches.has(c)) continue
      const d = Math.hypot(px - x, py - y)
      if (d < near) [near, best] = [d, c]
    }
    if (best) return best
    if (this.view.h > SCENES) return null
    const g = this.ground(px, py)
    if (this.view.h < 2600 && Math.hypot(g.x - this.dog.group.position.x, g.y + this.dog.group.position.z) < 30) return 'dog'
    for (const s of this.scenes) {
      const dx = g.x - s.group.position.x
      const dy = g.y + s.group.position.z
      const [cos, sin] = [Math.cos(-YAW), Math.sin(-YAW)]
      if (Math.abs(dx * cos - dy * sin) < HALF && Math.abs(dx * sin + dy * cos) < HALF + 30) return s.company
    }
    return null
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame)
    if (document.hidden) return
    const f = this.flight
    if (f) {
      const u = f.ms ? Math.min(1, (now - f.start) / f.ms) : 1
      const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2
      this.view.x = f.from.x + (f.to.x - f.from.x) * e
      this.view.y = f.from.y + (f.to.y - f.from.y) * e
      this.view.h = f.from.h * (f.to.h / f.from.h) ** e
      this.dirty = true
      if (u === 1) {
        this.flight = null
        f.done?.()
      }
    }
    const reach = this.view.h * Math.max(1, innerWidth / innerHeight)
    let moving = false
    for (const s of this.scenes) {
      s.group.visible = this.view.h < SCENES
      const inView = s.group.visible && Math.hypot(s.group.position.x - this.view.x, -s.group.position.z - this.view.y) < reach
      if (inView && !this.calm.matches && this.view.h < 3500) {
        s.tick(now / 1000)
        moving = true
      }
    }
    this.dog.group.visible = this.view.h < 2600
    if (moving && this.dog.group.visible) this.dog.tick(now / 1000)
    if (!this.dirty && !moving) return
    const still = !this.dirty
    this.dirty = false
    this.place()
    if (!still) {
      const aspect = innerWidth / innerHeight
      // Fetch the streets at the destination first, then show what is loaded on the way there.
      if (this.flight) this.city.update(this.flight.to.x, this.flight.to.y, this.flight.to.h, aspect)
      this.city.update(this.view.x, this.view.y, this.view.h, aspect, !this.flight)
      this.drawLights()
      this.drawLabels()
    }
    if (this.view.h < SCENES) this.gl.shadowMap.needsUpdate = true
    this.gl.render(this.world, this.camera)
  }

  private width() {
    return Math.max(20, (this.view.h / innerHeight) * (this.view.h > REGION ? 9 : 15))
  }

  private drawLights() {
    const w = this.width()
    const o = new Object3D()
    const color = new Color()
    const dim = paint('dim', this.night)
    const hide = new Matrix4().makeScale(0, 0, 0)
    const v = new Vector3()
    this.screen.clear()
    this.order.forEach((c, i) => {
      const on = this.store.matches.has(c)
      if ((!on && this.view.h > REGION * 2) || (this.view.h < SCENES && this.staged.has(c))) return this.lights.setMatrixAt(i, hide)
      const big = c === this.hot || c === this.selected ? 1.5 : on ? 1 : 0.55
      const lift = (this.floors.get(c)! + 0.5) * w * FLOOR
      o.position.set(c.xy[0], lift, -c.xy[1])
      o.scale.setScalar(w * big)
      o.rotation.y = YAW
      o.updateMatrix()
      this.lights.setMatrixAt(i, o.matrix)
      color.set(SECTORS[c.sector][1])
      if (!on) color.copy(dim)
      this.lights.setColorAt(i, color)
      v.set(c.xy[0], lift, -c.xy[1]).project(this.camera)
      if (Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05) this.screen.set(c, [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight])
    })
    this.lights.instanceMatrix.needsUpdate = true
    if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true
  }

  private drawLabels() {
    const used = new Set<string>()
    const taken: [number, number, number, number][] = this.covers().map((r) => [r.left, r.top, r.right, r.bottom])
    const small = innerWidth < 760
    const place = (key: string, x: number, y: number, make: () => HTMLElement, force = false) => {
      let l = this.labels.get(key)
      if (!l) {
        const el = make()
        this.overlay.append(el)
        this.labels.set(key, (l = { el, w: el.offsetWidth, hgt: el.offsetHeight }))
      }
      x = Math.min(innerWidth - l.w / 2 - 8, Math.max(l.w / 2 + 8, x))
      const box: [number, number, number, number] = [x - l.w / 2 - 5, y - l.hgt - 3, x + l.w / 2 + 5, y + 3]
      if (!force && taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return false
      taken.push(box)
      used.add(key)
      l.el.style.transform = `translate(${Math.round(x - l.w / 2)}px, ${Math.round(y - l.hgt)}px)`
      l.el.style.visibility = 'visible'
      return true
    }
    const v = new Vector3()
    const px = (x: number, y: number, z: number): [number, number] | null => {
      v.set(x, z, -y).project(this.camera)
      return Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02 ? [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight] : null
    }
    const chosen = [this.selected, this.hot].filter((c) => c !== null)

    if (this.view.h > REGION) {
      const groups = new Map<string, Company[]>()
      for (const c of this.store.matches) groups.set(c.area, [...(groups.get(c.area) ?? []), c])
      for (const a of [...this.store.areas].sort((p, q) => (groups.get(q.name)?.length ?? 0) - (groups.get(p.name)?.length ?? 0))) {
        const list = groups.get(a.name)
        if (!list) continue
        const p = px(a.at[0], a.at[1], 0)
        const names = list.slice(0, small ? 2 : 3).map((c) => c.name).join(', ')
        if (p) place(`area ${a.name} ${list.length} ${names}`, p[0], p[1] - 14, () => this.areaLabel(a, list.length, names))
      }
    } else {
      const lift = this.width() * FLOOR
      const max = small ? 16 : 46
      const rows = [...new Set([...chosen, ...this.store.matches])]
      for (const c of rows) {
        if (used.size >= max) break
        const s = this.staged.get(c)
        const staged = s && this.view.h < SCENES
        const p = staged ? px(s.group.position.x, -s.group.position.z, 150) : px(c.xy[0], c.xy[1], (this.floors.get(c) ?? 0) * lift + lift * 1.4)
        const full = !!c.sign && this.view.h < SIGNS
        if (p) place(`${c.id} ${full}`, p[0], p[1] - 4, () => this.companyLabel(c, full), chosen.includes(c))
      }
    }
    for (const [k, l] of this.labels)
      if (!used.has(k)) {
        if (this.labels.size > 400) {
          l.el.remove()
          this.labels.delete(k)
        } else l.el.style.visibility = 'hidden'
      }
  }

  private areaLabel(a: Area, n: number, names: string) {
    const el = document.createElement('button')
    el.tabIndex = -1
    el.className = 'area'
    const b = document.createElement('b')
    b.textContent = `${a.name} `
    const count = document.createElement('i')
    count.textContent = String(n)
    b.append(count)
    const s = document.createElement('span')
    s.textContent = names
    el.append(b, s)
    el.addEventListener('click', () => this.onArea(a))
    return el
  }

  private companyLabel(c: Company, full: boolean) {
    const el = document.createElement('button')
    el.tabIndex = -1
    el.className = full ? 'sign' : 'name'
    el.style.setProperty('--c', SECTORS[c.sector][1])
    const b = document.createElement('b')
    b.textContent = c.name
    el.append(b)
    if (full) {
      const s = document.createElement('span')
      s.textContent = c.sign!
      el.append(s)
    }
    el.addEventListener('click', () => this.onPick(c))
    el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.setHot(c, e.clientX, e.clientY))
    el.addEventListener('pointerleave', () => this.setHot(null, 0, 0))
    return el
  }
}

const middle = (p: { x: number; y: number }[]) => [p.reduce((s, v) => s + v.x, 0) / p.length, p.reduce((s, v) => s + v.y, 0) / p.length]
const gap = (p: { x: number; y: number }[]) => (p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0)
