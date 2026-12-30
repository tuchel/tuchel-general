import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshLambertMaterial, Object3D, ShapeUtils, Vector2,
} from 'three'
import { paint, type Paint } from './light'

type Poly = number[][]
type Region = { tile: number; town: Poly[]; green: Poly[]; water: Poly[]; road: Poly[]; rail: Poly[] }
type Tile = { b: number[][]; road: Poly[]; major: Poly[]; rail: Poly[]; water: Poly[]; green: Poly[]; trees: number[] }
export type Plot = { x: number; y: number; half: number }

/** Every plot is turned the same way, so that scenes face the viewer at a pleasing angle. */
export const YAW = (-35 * Math.PI) / 180 + 0.62
const ROOFS = ['#ffffff', '#ffffff', '#8fcbea', '#ffffff', '#f6cf4a', '#e6edf1', '#f4a45a', '#ffffff'].map((c) => new Color(c))
const WALLS = ['#ffffff', '#f4f7f8', '#e6edf1'].map((c) => new Color(c))
const SHOW_TILES = 5200 // view height in meters below which street detail appears
const KEEP_TILES = 60
const base = `${import.meta.env.BASE_URL}city/`

function unpack(ring: number[], scale: number, x0: number, y0: number, from = 0) {
  const out: Vector2[] = []
  let x = 0
  let y = 0
  for (let i = from; i < ring.length; i += 2) {
    x += ring[i]
    y += ring[i + 1]
    out.push(new Vector2(x * scale + x0, y * scale + y0))
  }
  return out
}

/** Triangles that always face up. */
function* triangles(outer: Vector2[], holes: Vector2[][] = []) {
  const points = [outer, ...holes].flat()
  for (const [a, b, c] of ShapeUtils.triangulateShape(outer, holes)) {
    const up = (points[b].x - points[a].x) * (points[c].y - points[a].y) > (points[c].x - points[a].x) * (points[b].y - points[a].y)
    yield up ? [a, b, c] : [a, c, b]
  }
}

function flat(polys: Poly[], scale = 1, x0 = 0, y0 = 0) {
  const pos: number[] = []
  const idx: number[] = []
  for (const p of polys) {
    const rings = p.map((r) => unpack(r, scale, x0, y0)).filter((r) => r.length > 2)
    if (!rings.length) continue
    const start = pos.length / 3
    for (const r of rings) for (const v of r) pos.push(v.x, 0, -v.y)
    for (const f of triangles(rings[0], rings.slice(1))) idx.push(start + f[0], start + f[1], start + f[2])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(idx)
  return g
}

/** A mountain with a snow cap. */
function peak() {
  const g = new ConeGeometry(1, 1, 5, 3).toNonIndexed()
  const p = g.getAttribute('position')
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i += 3) {
    const middle = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
    const c = new Color(middle > 0.1 ? '#ffffff' : middle > -0.18 ? '#a9cfe3' : '#7fb3cf')
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3)
  }
  g.setAttribute('color', new BufferAttribute(col, 3))
  return g
}

export class City {
  group = new Group()
  night = { value: 0 }
  private paints = new Map<Paint, MeshLambertMaterial>()
  private walls: MeshLambertMaterial
  private trees = new IcosahedronGeometry(1, 1)
  private known = new Set<string>()
  private tiles = new Map<string, Group | null>()
  private size = 1000
  private alps?: InstancedMesh

  constructor(private plots: Plot[], private redraw: () => void) {
    this.walls = new MeshLambertMaterial({ vertexColors: true })
    // Windows are drawn by the shader, so a tile of 700 buildings stays one object.
    this.walls.onBeforeCompile = (s) => {
      s.uniforms.night = this.night
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 wall; varying vec3 vWall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float night; varying vec3 vWall;\nfloat pick(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9137.5); }')
        .replace(
          '#include <opaque_fragment>',
          `if (vWall.x >= 0.0) {
            vec2 grid = vec2(vWall.x / 5.0, vWall.y / 4.0);
            vec2 cell = fract(grid);
            float near = 1.0 - smoothstep(0.25, 0.7, fwidth(grid.x) + fwidth(grid.y));
            float pane = step(0.28, cell.x) * step(cell.x, 0.72) * step(0.3, cell.y) * step(cell.y, 0.78) * near;
            float lit = step(0.68, pick(floor(grid) + vWall.z));
            outgoingLight = mix(outgoingLight, mix(vec3(0.36, 0.60, 0.74), mix(outgoingLight * 0.7, vec3(1.0, 0.70, 0.17), lit), night), pane * mix(0.75, 1.0, night));
          }
          #include <opaque_fragment>`,
        )
    }
  }

  private paint(name: Paint) {
    let m = this.paints.get(name)
    if (!m) this.paints.set(name, (m = new MeshLambertMaterial({ color: paint(name, this.night.value), depthWrite: false })))
    return m
  }

  setNight(n: number) {
    this.night.value = n
    for (const [name, m] of this.paints) {
      paint(name, n, m.color)
      if (name === 'major') m.emissive.copy(m.color).multiplyScalar(n * 0.7) // main roads glow at night
    }
    paint('building', n, this.walls.color)
  }

  /** Flat layers do not write depth. They are painted in this order, so they never flicker. */
  private lay(name: Paint, g: BufferGeometry, order: number, into: Group = this.group) {
    const m = new Mesh(g, this.paint(name))
    m.renderOrder = order
    m.receiveShadow = true
    into.add(m)
  }

  async load() {
    const [region, tiles] = (await Promise.all(['region.json', 'tiles.json'].map(async (f) => (await fetch(base + f)).json()))) as [Region, [number, number][]]
    this.size = region.tile
    for (const [x, y] of tiles) this.known.add(`${x}_${y}`)
    const land = new BufferGeometry()
    const s = 400_000
    land.setAttribute('position', new BufferAttribute(new Float32Array([-s, 0, s, s, 0, s, s, 0, -s, -s, 0, -s]), 3))
    land.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
    land.setIndex([0, 1, 2, 0, 2, 3])
    this.lay('ground', land, -20)
    this.lay('town', flat(region.town), -19)
    this.lay('green', flat(region.green), -18)
    this.lay('water', flat(region.water), -17)
    this.lay('rail', flat(region.rail), -16)
    this.lay('major', flat(region.road), -15)
    this.raiseAlps()
    this.redraw()
  }

  /** A stylized ridge south of the lakes, seen when the map is zoomed out or arrives from the south. */
  private raiseAlps() {
    const n = 90
    const m = (this.alps = new InstancedMesh(peak(), new MeshLambertMaterial({ flatShading: true, vertexColors: true }), n))
    const o = new Object3D()
    for (let i = 0; i < n; i++) {
      const row = i % 3
      const h = 1500 + ((i * 2741) % 1700) + row * 700
      o.position.set(-62_000 + (i / n) * 124_000, h / 2, 47_000 + row * 4200 + ((i * 1613) % 1800))
      o.scale.set(h * 1.5, h, h * 1.3)
      o.rotation.y = i * 1.7
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    this.group.add(m)
    this.paints.set('alps', m.material as MeshLambertMaterial)
    paint('alps', this.night.value, (m.material as MeshLambertMaterial).color)
  }

  /** Shows the street tiles around the view and drops the oldest ones out of memory. `load` is off for places a flight only passes. */
  update(x: number, y: number, height: number, aspect: number, load = true) {
    const near = height < SHOW_TILES
    if (this.alps) this.alps.visible = height > 20_000
    const reach = height * Math.max(1.1, aspect * 0.75) + 300
    const want: [number, string][] = []
    if (near)
      for (let i = Math.floor((x - reach) / this.size); i <= (x + reach) / this.size; i++)
        for (let j = Math.floor((y - reach) / this.size); j <= (y + reach) / this.size; j++)
          if (this.known.has(`${i}_${j}`)) want.push([Math.hypot((i + 0.5) * this.size - x, (j + 0.5) * this.size - y), `${i}_${j}`])
    want.sort((a, b) => a[0] - b[0])
    const names = new Set(want.map((w) => w[1]))
    for (const [k, g] of this.tiles) if (g) g.visible = names.has(k)
    for (const [k, g] of this.tiles) {
      if (this.tiles.size <= KEEP_TILES) break
      if (!g || names.has(k)) continue
      g.traverse((o) => (o as Mesh).geometry?.dispose())
      this.group.remove(g)
      this.tiles.delete(k)
    }
    if (load) for (const [, k] of want) if (!this.tiles.has(k)) void this.loadTile(k)
  }

  private queue: Promise<unknown> = Promise.resolve()

  private async loadTile(key: string) {
    this.tiles.set(key, null)
    try {
      const response = await fetch(`${base}t_${key}.json`)
      if (!response.ok) throw new Error(`tile ${key}: ${response.status}`)
      const t = (await response.json()) as Tile
      // One tile per frame keeps panning smooth while several arrive at once.
      this.queue = this.queue.then(() => new Promise((r) => requestAnimationFrame(r))).then(() => {
        const g = this.buildTile(t, key)
        this.tiles.set(key, g)
        this.group.add(g)
        this.redraw()
      })
    } catch (e) {
      console.warn(e)
      setTimeout(() => this.tiles.delete(key), 5000)
    }
  }

  private covered(x: number, y: number, margin: number) {
    const c = Math.cos(-YAW)
    const s = Math.sin(-YAW)
    return this.plots.some((p) => {
      const dx = x - p.x
      const dy = y - p.y
      return Math.abs(dx * c - dy * s) < p.half + margin && Math.abs(dx * s + dy * c) < p.half + margin
    })
  }

  private buildTile(t: Tile, key: string) {
    const [x0, y0] = key.split('_').map((v) => Number(v) * this.size)
    const g = new Group()
    const layers: [Paint, Poly[]][] = [['park', t.green], ['water', t.water], ['rail', t.rail], ['road', t.road], ['major', t.major]]
    layers.forEach(([name, polys], i) => polys.length && this.lay(name, flat(polys, 0.1, x0, y0), i - 10, g))

    const pos: number[] = []
    const nor: number[] = []
    const col: number[] = []
    const wall: number[] = []
    const idx: number[] = []
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color, u: number, v: number, seed: number) => {
      pos.push(x, y, z)
      nor.push(nx, ny, nz)
      col.push(c.r, c.g, c.b)
      wall.push(u, v, seed)
    }
    t.b.forEach((b, n) => {
      const ring = unpack(b, 0.1, x0, y0, 1)
      if (ring.length < 3 || ring.some((v) => this.covered(v.x, v.y, 8))) return
      if (ShapeUtils.isClockWise(ring)) ring.reverse()
      const h = b[0] * 0.12 // a little taller than life, so that heights read from far away
      const seed = (n * 7) % 97
      const small = h < 17 && ShapeUtils.area(ring) < 900
      const side = WALLS[seed % WALLS.length]
      const top = small ? ROOFS[seed % ROOFS.length] : WALLS[(seed >> 2) % WALLS.length]
      let u = 0
      ring.forEach((a, i) => {
        const c = ring[(i + 1) % ring.length]
        const l = Math.hypot(c.x - a.x, c.y - a.y) || 1
        const nx = (c.y - a.y) / l
        const nz = (c.x - a.x) / l
        const at = pos.length / 3
        const windows = l > 7 && h > 6
        put(a.x, 0, -a.y, nx, 0, nz, side, windows ? u : -1, 0, seed)
        put(c.x, 0, -c.y, nx, 0, nz, side, windows ? u + l : -1, 0, seed)
        put(c.x, h, -c.y, nx, 0, nz, side, windows ? u + l : -1, h, seed)
        put(a.x, h, -a.y, nx, 0, nz, side, windows ? u : -1, h, seed)
        idx.push(at, at + 1, at + 2, at, at + 2, at + 3)
        u += Math.ceil(l / 5) * 5
      })
      const at = pos.length / 3
      for (const v of ring) put(v.x, h, -v.y, 0, 1, 0, top, -1, 0, seed)
      for (const f of triangles(ring)) idx.push(at + f[0], at + f[1], at + f[2])
    })
    if (idx.length) {
      const geo = new BufferGeometry()
      geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
      geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
      geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
      geo.setAttribute('wall', new BufferAttribute(new Float32Array(wall), 3))
      geo.setIndex(idx)
      const m = new Mesh(geo, this.walls)
      m.castShadow = m.receiveShadow = true
      g.add(m)
    }

    const spots: [number, number][] = []
    for (let i = 0; i < t.trees.length; i += 2) {
      const x = t.trees[i] + x0
      const y = t.trees[i + 1] + y0
      if (!this.covered(x, y, 3)) spots.push([x, y])
    }
    if (spots.length) {
      let m = this.paints.get('tree')
      if (!m) this.paints.set('tree', (m = new MeshLambertMaterial({ color: paint('tree', this.night.value), flatShading: true })))
      const trees = new InstancedMesh(this.trees, m, spots.length)
      const o = new Object3D()
      const tint = new Color()
      spots.forEach(([x, y], i) => {
        const s = 3.4 + ((i * 37) % 32) / 10
        o.position.set(x, s * 1.05, -y)
        o.scale.set(s, s * 1.15, s)
        o.updateMatrix()
        trees.setMatrixAt(i, o.matrix)
        trees.setColorAt(i, tint.setScalar(0.85 + ((i * 53) % 40) / 100))
      })
      trees.castShadow = true
      g.add(trees)
    }
    return g
  }
}
