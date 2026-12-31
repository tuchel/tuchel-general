import {
  BoxGeometry, BufferAttribute, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, OrthographicCamera, PCFShadowMap, Scene as World,
  Vector3, WebGLRenderer,
} from 'three'
import { City, YAW } from './city'
import { SECTORS, type Area, type Company, type Store } from './data'
import { paint } from './light'
import { Exhibits, PLINTH, seat, TALL } from './exhibits'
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
  private flight: { from: View; to: View; start: number; ms: number; straight?: boolean; done?: () => void } | null = null
  private labels = new Map<string, Label>()
  private pointers = new Map<number, { x: number; y: number }>()
  private moved = 0
  private tapped: (() => void) | null = null // the label under the finger
  private glide = { x: 0, y: 0, at: 0 } // meters per millisecond, so that a flick keeps moving
  private lastTap = { at: 0, x: 0, y: 0 }
  private pace = { last: 0, slow: 0, ratio: 0, skip: 0 }
  private screen = new Map<Company, [x: number, y: number, reach: number]>()
  private placed: Company[]
  private seats: Map<Company, [number, number]>
  private exhibits: Exhibits
  private models = new Set<Company>()
  private calm = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(private canvas: HTMLCanvasElement, private overlay: HTMLElement, private store: Store) {
    this.gl = new WebGLRenderer({ canvas, antialias: true })
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = PCFShadowMap
    this.gl.shadowMap.autoUpdate = false
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(innerWidth < 760 ? 1024 : 2048)
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 1.5
    this.sun.shadow.intensity = 0.55
    this.world.background = new Color()
    this.world.add(this.sun, this.sun.target, this.sky)

    this.placed = store.companies.filter((c) => !c.nowhere)
    const staged = this.placed.filter((c) => c.depth === 'scene' && hasScene(c.id))
    const plots = staged.map((c) => ({ x: (c.plot ?? c.xy)[0], y: (c.plot ?? c.xy)[1], half: HALF }))
    this.city = new City(plots, () => (this.dirty = true))
    const small = this.placed.filter((c) => !staged.includes(c))
    this.seats = seat(small, plots)
    this.exhibits = new Exhibits(this.placed, AZIMUTH)
    this.world.add(this.exhibits.group)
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
    for (const c of this.placed) {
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
    const near = this.scenes.length ? this.scenes[week % this.scenes.length].company : this.placed[0]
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
    this.exhibits.setNight(n)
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
    const best = Math.min(devicePixelRatio, small ? 2 : 1.75)
    this.pace.ratio = this.pace.ratio ? Math.min(this.pace.ratio, best) : best
    this.gl.setPixelRatio(this.pace.ratio)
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

  /** Moves the view. `rise` is the height above ground of the point to center, in meters. */
  fly(x: number, y: number, h: number, ms = 1400, rise = 0, done?: () => void) {
    const pixel = h / innerHeight
    const right = ((this.inset.right - this.inset.left) / 2) * pixel
    const up = (-this.inset.bottom / 2) * pixel + rise * Math.cos(TILT)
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
    if (c.nowhere) return
    const [x, y] = this.spot(c)
    const phone = innerWidth < 760
    this.fly(x, y, this.staged.has(c) ? (phone ? 820 : 560) : phone ? 560 : 460, 1400, this.staged.has(c) ? 40 : PLINTH + TALL / 2 + 14)
  }

  /** Where a company's scene or plinth stands. */
  private spot(c: Company) {
    return this.staged.has(c) ? (c.plot ?? c.xy) : this.seats.get(c)!
  }

  /** The first visit comes in from the Alps, over the lakes. */
  arrive() {
    if (this.calm.matches) return
    this.view = { x: -14_000, y: -43_000, h: 26_000 }
    this.fly(-1200, -700, 15_000, 5200)
  }

  private listen() {
    const c = this.canvas
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button) return
      c.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pointers.size === 1) this.moved = 0
      else this.tapped = null
      this.flight = null
      this.glide = { x: 0, y: 0, at: 0 }
      c.classList.add('pointed')
      c.focus({ preventScroll: true })
    }
    c.addEventListener('pointerdown', (e) => ((this.tapped = null), down(e)))
    // Labels lie above the map. Dragging or pinching has to work on them too.
    this.overlay.addEventListener('pointerdown', down)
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
      if (this.moved < (e.pointerType === 'mouse' ? 5 : 9)) return
      this.place()
      const g0 = this.ground(ax, ay)
      const g1 = this.ground(bx, by)
      const [dx, dy] = [g0.x - g1.x, g0.y - g1.y]
      this.view.x += dx
      this.view.y += dy
      this.clamp(this.view)
      this.place()
      if (spread && gap(after)) this.zoom(spread / gap(after), bx, by)
      const now = e.timeStamp
      const ms = Math.max(4, now - this.glide.at)
      this.glide = this.pointers.size > 1 ? { x: 0, y: 0, at: now } : { x: this.glide.x * 0.6 + (dx / ms) * 0.4, y: this.glide.y * 0.6 + (dy / ms) * 0.4, at: now }
      this.dirty = true
    })
    const up = (e: PointerEvent) => {
      const was = this.pointers.delete(e.pointerId)
      if (!was || this.pointers.size) return
      if (this.moved >= (e.pointerType === 'mouse' ? 5 : 9)) {
        // Only a quick release counts as a flick.
        if (e.timeStamp - this.glide.at > 60 || this.calm.matches) this.glide = { x: 0, y: 0, at: 0 }
        return
      }
      if (e.type !== 'pointerup') return
      if (this.tapped) return this.tapped()
      const now = e.timeStamp // the time of the touch itself, also when a frame was slow
      const hit = this.hit(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 26)
      const twice = now - this.lastTap.at < 320 && Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 30
      this.lastTap = { at: now, x: e.clientX, y: e.clientY }
      if (!hit && twice) this.zoomTo(0.5, e.clientX, e.clientY)
      else this.onPick(hit)
    }
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('pointerleave', () => this.setHot(null, 0, 0))
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const step = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY
      this.zoom(Math.exp(Math.max(-120, Math.min(120, step)) * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY)
    }
    c.addEventListener('wheel', wheel, { passive: false })
    this.overlay.addEventListener('wheel', wheel, { passive: false })
    c.addEventListener('keydown', (e) => {
      c.classList.remove('pointed')
      const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
      if (go) this.pan(go[0] * innerWidth * 0.2, go[1] * innerHeight * 0.2)
      else if (e.key === '+' || e.key === '=') this.zoomTo(0.6)
      else if (e.key === '-') this.zoomTo(1.7)
      else return
      e.preventDefault()
    })
  }

  /** Moves the view by pixels, to the right and up. */
  private pan(right: number, up: number) {
    const pixel = this.view.h / innerHeight
    this.view.x += (Math.cos(AZIMUTH) * right - (Math.sin(AZIMUTH) * up) / Math.sin(TILT)) * pixel
    this.view.y += (Math.sin(AZIMUTH) * right + (Math.cos(AZIMUTH) * up) / Math.sin(TILT)) * pixel
    this.clamp(this.view)
    this.dirty = true
  }

  /** Zooms in one smooth step and keeps the point under the pixel in place. */
  zoomTo(factor: number, px = innerWidth / 2, py = innerHeight / 2) {
    const from = { ...this.view }
    this.zoom(factor, px, py)
    const to = { ...this.view }
    this.view = from
    this.flight = { from: { ...from }, to, start: performance.now(), ms: this.calm.matches ? 0 : 320, straight: true }
    this.dirty = true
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
    for (const [c, [x, y, size]] of this.screen) {
      if (this.store.active && !this.store.matches.has(c)) continue
      const d = Math.hypot(px - x, py - y) * (reach / Math.max(reach, size))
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
      this.view.h = f.from.h * (f.to.h / f.from.h) ** e
      // While zooming on a point, the view has to move in step with the height, or the point would drift.
      const m = f.straight && f.to.h !== f.from.h ? (this.view.h - f.from.h) / (f.to.h - f.from.h) : e
      this.view.x = f.from.x + (f.to.x - f.from.x) * m
      this.view.y = f.from.y + (f.to.y - f.from.y) * m
      this.dirty = true
      if (u === 1) {
        this.flight = null
        f.done?.()
      }
    }
    this.keepPace(now)
    if (!this.pointers.size && (this.glide.x || this.glide.y)) {
      const ms = Math.min(40, now - this.pace.last || 16)
      this.view.x += this.glide.x * ms
      this.view.y += this.glide.y * ms
      const k = Math.exp(-ms / 260)
      this.glide.x *= k
      this.glide.y *= k
      if (Math.hypot(this.glide.x, this.glide.y) * 1000 < this.view.h * 0.02) this.glide = { x: 0, y: 0, at: 0 }
      this.clamp(this.view)
      this.dirty = true
    }
    this.pace.last = now
    const reach = this.view.h * Math.max(1, innerWidth / innerHeight)
    let moving = false
    for (const s of this.scenes) {
      s.group.visible = this.view.h < SCENES
      const inView = s.group.visible && Math.hypot(s.group.position.x - this.view.x, -s.group.position.z - this.view.y) < reach
      if (inView && !this.calm.matches && (this.view.h < 3500 || (this.view.h >= SCENES && this.models.size > 0))) {
        s.tick(now / 1000)
        moving = true
      }
    }
    const lively = this.exhibits.moving && !this.calm.matches && (this.view.h < 3500 || (this.view.h >= SCENES && this.models.size > 0))
    moving ||= lively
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
      this.taken = []
      if (this.view.h > REGION) {
        this.drawLabels(() => this.drawModels(now / 1000))
        this.drawLights()
      } else {
        this.drawModels(now / 1000)
        this.drawLights()
        this.drawLabels()
      }
    } else if (lively) this.exhibits.tick(now / 1000)
    // Shadows of moving parts are redrawn every third frame, which nobody sees and phones need.
    if (this.view.h < SCENES && (!still || this.pace.skip++ % 3 === 0)) this.gl.shadowMap.needsUpdate = true
    this.gl.render(this.world, this.camera)
  }

  /** Lowers the resolution step by step when a device cannot keep up, instead of letting the map stutter. */
  private keepPace(now: number) {
    const ms = now - this.pace.last
    if (ms > 250) return // the page was idle or in the background
    this.pace.slow = ms > 26 ? this.pace.slow + 1 : Math.max(0, this.pace.slow - 0.5)
    if (this.pace.slow < 45 || this.pace.ratio <= 1) return
    this.pace.slow = 0
    this.pace.ratio = Math.max(1, this.pace.ratio - 0.35)
    this.gl.setPixelRatio(this.pace.ratio)
    this.dirty = true
  }

  private width() {
    return Math.max(20, (this.view.h / innerHeight) * (this.view.h > REGION ? 9 : 15))
  }

  /** How large models are drawn: life size up close, larger than life from afar so that they stay readable. */
  private size() {
    const pixel = this.view.h / innerHeight
    return Math.max(1, (pixel * (this.view.h >= SCENES ? (innerWidth < 760 ? 40 : 50) : innerWidth < 760 ? 36 : 40)) / 48)
  }

  private toScreen(x: number, y: number, z: number): [number, number] | null {
    const v = this.probe.set(x, z, -y).project(this.camera)
    return Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.15 ? [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight] : null
  }
  private probe = new Vector3()

  /** Shows as many models as fit without covering each other, highest score first. The others stay lights. */
  private drawModels(t: number) {
    this.models.clear()
    this.screen.clear()
    this.exhibits.begin()
    // From afar the models move toward the camera, which changes nothing on screen except that no light covers them.
    this.exhibits.group.position.copy(TOWARD).multiplyScalar(this.view.h >= SCENES ? 2500 : 0)
    {
      // From afar only the highest-rated companies stand out, spread over the region and clear of its labels.
      const far = this.view.h >= SCENES
      const small = innerWidth < 760
      const size = this.size()
      const wide = (48 * size) / (this.view.h / innerHeight)
      const [gapX, gapY] = far ? (small ? [1.45, 1.5] : [2, 1.9]) : [1.05, 1.25]
      const max = far ? (small ? 14 : 30) : Infinity
      const seen: [number, number][] = []
      const chosen = [this.selected, this.hot].filter((c) => c !== null)
      for (const c of new Set([...chosen, ...this.store.matches])) {
        if (c.nowhere) continue
        if (far && c.score < 60 && !this.store.active && c !== this.hot) continue
        const at = far ? c.xy : this.seats.get(c)
        const p = at && this.toScreen(...at, PLINTH + 26 * size)
        if (seen.length >= max) break
        if (!p || (size > 1 && seen.some((q) => Math.abs(q[0] - p[0]) < wide * gapX && Math.abs(q[1] - p[1]) < wide * gapY))) continue
        if (far && this.taken.some((t) => p[0] + wide * 0.6 > t[0] && p[0] - wide * 0.6 < t[2] && p[1] + wide * 0.75 > t[1] && p[1] - wide * 0.7 < t[3])) continue
        seen.push(p)
        this.models.add(c)
        this.exhibits.put(c, ...at, size * (c === this.hot || c === this.selected ? 1.12 : 1))
        this.screen.set(c, [...p, wide * 0.62])
      }
    }
    this.exhibits.end(t)
  }

  private drawLights() {
    const w = this.width() * (this.view.h < SCENES ? 0.6 : 1)
    const o = new Object3D()
    const color = new Color()
    const dim = paint('dim', this.night)
    const hide = new Matrix4().makeScale(0, 0, 0)
    const close = this.view.h < SCENES
    ;(this.lights.material as MeshBasicMaterial).depthTest = true // models stand in front of the lights
    this.order.forEach((c, i) => {
      const on = this.store.matches.has(c)
      if ((!on && this.view.h > REGION * 2) || this.models.has(c) || (close && this.staged.has(c))) return this.lights.setMatrixAt(i, hide)
      const big = c === this.hot || c === this.selected ? 1.5 : on ? 1 : 0.55
      const lift = close ? PLINTH + w * 0.3 : (this.floors.get(c)! + 0.5) * w * FLOOR
      const [x, y] = close ? this.seats.get(c)! : c.xy
      o.position.set(x, lift, -y)
      o.scale.setScalar(w * big)
      o.rotation.y = YAW
      o.updateMatrix()
      this.lights.setMatrixAt(i, o.matrix)
      color.set(SECTORS[c.sector][1])
      if (!on) color.copy(dim)
      this.lights.setColorAt(i, color)
      const p = this.toScreen(x, y, lift)
      if (p) this.screen.set(c, [...p, 0])
    })
    this.lights.instanceMatrix.needsUpdate = true
    if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true
  }

  private taken: [number, number, number, number][] = [] // screen boxes of labels and panels

  /** From afar the neighborhoods are named first, and `between` puts the models into the space that is left. */
  private drawLabels(between?: () => void) {
    const used = new Set<string>()
    const taken = this.taken = this.covers().map((r): [number, number, number, number] => [r.left, r.top, r.right, r.bottom])
    const small = innerWidth < 760
    const place = (key: string, x: number, y: number, make: () => HTMLElement, force = false, avoid?: Company, share = 0) => {
      let l = this.labels.get(key)
      if (!l) {
        const el = make()
        this.overlay.append(el)
        this.labels.set(key, (l = { el, w: el.offsetWidth, hgt: el.offsetHeight }))
      }
      x = Math.min(innerWidth - l.w / 2 - 8, Math.max(l.w / 2 + 8, x))
      const box: [number, number, number, number] = [x - l.w / 2 - 5, y - l.hgt - 3, x + l.w / 2 + 5, y + 3]
      if (!force && taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return false
      if (!force && avoid)
        for (const [c, [mx, my, r]] of this.screen) {
          if (c === avoid || !r) continue
          const cover = Math.max(0, Math.min(box[2], mx + r * 0.7) - Math.max(box[0], mx - r * 0.7)) * Math.max(0, Math.min(box[3], my + r * 0.7) - Math.max(box[1], my - r * 0.7))
          if (cover > share * (r * 1.4) ** 2) return false
        }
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
      between?.()
    }
    if (between || this.view.h <= REGION) {
      const lift = this.width() * FLOOR
      const max = small ? 16 : 46
      const rows = [...new Set([...chosen, ...this.store.matches])]
      for (const c of rows) {
        if (used.size >= max) break
        const s = this.staged.get(c)
        const staged = s && this.view.h < SCENES
        if (c.nowhere) continue
        const model = this.models.has(c)
        if (between && !model) continue
        const at = this.view.h < SCENES && !staged ? this.seats.get(c)! : c.xy
        const p = staged ? px(s.group.position.x, -s.group.position.z, 150) : px(at[0], at[1], model ? (this.view.h < SCENES ? PLINTH : 0) + TALL * this.size() : this.view.h < SCENES ? PLINTH + lift * 1.6 : (this.floors.get(c) ?? 0) * lift + lift * 1.4)
        if (!p) continue
        const show = (full: boolean) => place(`${c.id} ${full}`, p[0], p[1] - 4, () => this.companyLabel(c, full), chosen.includes(c), c, full ? 0.05 : 0.35)
        // The open profile already says it, and a phone has no room for signs above it.
        const full = this.view.h < SIGNS && c !== this.selected && !(small && this.selected)
        if (!(full && show(true))) show(false)
        // Other signs keep clear of the scene that the open profile is about.
        if (staged && c === this.selected) {
          const m = innerHeight / this.view.h
          const mid = px(s.group.position.x, -s.group.position.z, 40)
          if (mid) taken.push([mid[0] - 100 * m, mid[1] - 60 * m, mid[0] + 100 * m, mid[1] + 70 * m])
        }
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
    el.addEventListener('pointerdown', () => (this.tapped = () => this.onArea(a)))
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
      s.textContent = c.sign ?? c.hover
      el.append(s)
    }
    el.addEventListener('pointerdown', () => (this.tapped = () => this.onPick(c)))
    el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.setHot(c, e.clientX, e.clientY))
    el.addEventListener('pointerleave', () => this.setHot(null, 0, 0))
    return el
  }
}

const middle = (p: { x: number; y: number }[]) => [p.reduce((s, v) => s + v.x, 0) / p.length, p.reduce((s, v) => s + v.y, 0) / p.length]
const gap = (p: { x: number; y: number }[]) => (p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0)
