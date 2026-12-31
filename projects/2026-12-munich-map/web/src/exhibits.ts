import {
  BoxGeometry, Color, Euler, Group, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type BufferGeometry,
} from 'three'
import { YAW } from './city'
import { SECTORS, type Company } from './data'
import { buildKit, type Kit } from './kits'

const CELL = 66 // meters between neighboring plinths
export const PLINTH = 30 // plinth height in meters, enough to clear most roofs
export const TALL = 56 // height of the tallest model

type Slot = { kit: number; index: number; phase: number }
type Parts = { kit: Kit; still: InstancedMesh | null; moving: InstancedMesh | null; count: number }

/** Finds each company a place of its own next to its door, best score first, so that no two plinths overlap. */
export function seat(companies: Company[], plots: { x: number; y: number; half: number }[]) {
  const [c, s] = [Math.cos(YAW), Math.sin(YAW)]
  const turn = (x: number, y: number): [number, number] => [x * c + y * s, -x * s + y * c]
  const taken = new Map<string, [number, number][]>()
  const key = (u: number, v: number) => `${Math.floor(u / CELL)}_${Math.floor(v / CELL)}`
  const blocks = plots.map((p) => ({ at: turn(p.x, p.y), r: p.half + CELL / 2 }))
  const free = (u: number, v: number) => {
    if (blocks.some((b) => Math.abs(u - b.at[0]) < b.r && Math.abs(v - b.at[1]) < b.r)) return false
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const [p, q] of taken.get(key(u + i * CELL, v + j * CELL)) ?? []) if (Math.abs(p - u) < CELL && Math.abs(q - v) < CELL) return false
    return true
  }
  const ring: [number, number][] = []
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) ring.push([i * CELL, j * CELL])
  ring.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
  const seats = new Map<Company, [number, number]>()
  for (const o of companies) {
    const [u, v] = turn(...o.xy)
    const [du, dv] = ring.find(([a, b]) => free(u + a, v + b)) ?? [0, 0]
    const [p, q] = [u + du, v + dv]
    taken.set(key(p, q), [...(taken.get(key(p, q)) ?? []), [p, q]])
    seats.set(o, [p * c - q * s, p * s + q * c])
  }
  return seats
}

/** Draws the shared kit. Each kind of model is one object on the graphics card, however many companies use it. */
export class Exhibits {
  group = new Group()
  private parts: Parts[] = []
  private slots = new Map<Company, Slot>()
  private plinths: InstancedMesh
  private caps: InstancedMesh
  private night = { value: 0 }
  private shown: { slot: Slot; base: Matrix4 }[] = []
  private face: Quaternion
  private flat = new Quaternion().setFromEuler(new Euler(0, YAW, 0))

  constructor(companies: Company[], azimuth: number) {
    this.face = new Quaternion().setFromEuler(new Euler(0, azimuth + 0.3, 0))
    const paint = new MeshLambertMaterial({ vertexColors: true })
    const plain = new MeshLambertMaterial({ color: '#ffffff' })
    for (const m of [paint, plain])
      m.onBeforeCompile = (s) => {
        s.uniforms.night = this.night
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float night;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.08 + night * 0.5);')
      }
    const ids = [...new Set(companies.map((c) => c.kit))]
    const total = new Map<string, number>()
    for (const c of companies) total.set(c.kit, (total.get(c.kit) ?? 0) + 1)
    const make = (g: BufferGeometry | null, m: MeshLambertMaterial, n: number) => {
      if (!g) return null
      const mesh = new InstancedMesh(g, m, n)
      mesh.count = 0
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.group.add(mesh)
      return mesh
    }
    for (const id of ids) {
      const kit = buildKit(id)
      this.parts.push({ kit, still: make(kit.still, paint, total.get(id)!), moving: make(kit.moving, paint, total.get(id)!), count: 0 })
    }
    companies.forEach((c, i) => this.slots.set(c, { kit: ids.indexOf(c.kit), index: 0, phase: (i * 1.7) % 6.28 }))
    this.plinths = make(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), plain, companies.length)!
    this.caps = make(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), plain, companies.length)!
  }

  setNight(n: number) {
    this.night.value = n
  }

  begin() {
    this.shown = []
    this.plinths.count = 0
    for (const p of this.parts) p.count = 0
  }

  put(c: Company, x: number, y: number, size: number) {
    const slot = this.slots.get(c)!
    const p = this.parts[slot.kit]
    const o = { slot, base: new Matrix4().compose(new Vector3(x, PLINTH + 3, -y), this.face, new Vector3(size, size, size)) }
    slot.index = p.count++
    this.shown.push(o)
    p.still?.setMatrixAt(slot.index, o.base)
    const i = this.plinths.count++
    const w = 54 * size
    this.plinths.setMatrixAt(i, new Matrix4().compose(new Vector3(x, 0, -y), this.flat, new Vector3(w * 0.94, PLINTH, w * 0.94)))
    this.plinths.setColorAt(i, new Color(SECTORS[c.sector][1]))
    this.caps.setMatrixAt(i, new Matrix4().compose(new Vector3(x, PLINTH, -y), this.flat, new Vector3(w, 3, w)))
  }

  end(t: number) {
    this.caps.count = this.plinths.count
    for (const m of [this.plinths, this.caps]) m.instanceMatrix.needsUpdate = true
    if (this.plinths.instanceColor) this.plinths.instanceColor.needsUpdate = true
    for (const p of this.parts) {
      if (p.still) (p.still.count = p.count), (p.still.visible = p.count > 0), (p.still.instanceMatrix.needsUpdate = true)
      if (p.moving) (p.moving.count = p.count), (p.moving.visible = p.count > 0)
    }
    this.tick(t)
  }

  /** Moves the moving part of every visible model. */
  tick(t: number) {
    const m = new Matrix4()
    const r = new Matrix4()
    for (const { slot, base } of this.shown) {
      const { kit, moving } = this.parts[slot.kit]
      if (!moving) continue
      const a = t * kit.speed + slot.phase
      if (kit.motion === 'spin') r.makeRotationY(a)
      else if (kit.motion === 'roll') r.makeRotationZ(-a)
      else if (kit.motion === 'sway') r.makeRotationZ(Math.sin(a) * 0.09)
      else if (kit.motion === 'bob') r.makeTranslation(0, Math.sin(a) * 1.8, 0)
      else r.makeScale(1, 1, 1).scale(new Vector3().setScalar(1 + Math.max(0, Math.sin(a * 2)) * 0.09))
      m.copy(base).multiply(new Matrix4().makeTranslation(kit.pivot)).multiply(r)
      moving.setMatrixAt(slot.index, m)
    }
    for (const p of this.parts) if (p.moving?.visible) p.moving.instanceMatrix.needsUpdate = true
  }

  get moving() {
    return this.shown.length > 0
  }
}
