import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, Curve, CylinderGeometry, DoubleSide, Group, Mesh, MeshLambertMaterial, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector3,
} from 'three'
import { YAW } from './city'
import type { Company } from './data'

/** Half the width of a plot in meters; scripts/check.mjs uses the same number. */
export const HALF = 104

const BLUE = '#0b74b8'
const ORANGE = '#f28c28'
const GREEN = '#2f9e5b'
const YELLOW = '#f6c921'
const PINK = '#ff4fa0'
const DARK = '#20303f'
const LIGHT = '#eef3f6'
const WOOD = '#ddb47c'
const GOLD = '#e0a92e'

type Tick = (t: number) => void
type Build = (g: Group, animate: (f: Tick) => void) => void

const materials = new Map<string, MeshLambertMaterial>()
let night = 0

/** Scene colors glow a little at night, as if each plot were lit. */
function mat(color: string, glow = 0.5, side: 0 | 2 = 0) {
  const key = `${color} ${glow} ${side}`
  let m = materials.get(key)
  if (!m) {
    m = new MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0, side })
    m.userData.glow = glow
    m.emissiveIntensity = glow * night
    materials.set(key, m)
  }
  return m
}

export function setSceneNight(n: number) {
  night = n
  for (const m of materials.values()) m.emissiveIntensity = m.userData.glow * n + (m.userData.glow > 1 ? 0.45 : 0)
}

const mesh = (g: BufferGeometry, color: string, x = 0, y = 0, z = 0, glow = 0.5) => {
  const m = new Mesh(g, mat(color, glow))
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}
const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0) => mesh(new BoxGeometry(w, h, d), c, x, y + h / 2, z)
const tube = (top: number, bottom: number, h: number, c: string, x = 0, y = 0, z = 0) => mesh(new CylinderGeometry(top, bottom, h, 28), c, x, y + h / 2, z)
const ball = (r: number, c: string, x = 0, y = 0, z = 0) => mesh(new SphereGeometry(r, 20, 14), c, x, y, z)
const at = <T extends Group | Mesh>(o: T, x: number, y: number, z: number, turn = 0) => {
  o.position.set(x, y, z)
  o.rotation.y = turn
  return o
}

function hall(g: Group, w: number, h: number, d: number, c: string) {
  const z = -HALF + d / 2 + 8
  g.add(box(w, h, d, c, 0, 0, z), box(w + 4, 4, d + 4, '#ffffff', 0, h, z))
  const n = Math.floor(w / 15)
  for (let i = 0; i < n; i++)
    for (let e = 0; e < Math.floor(h / 20); e++) g.add(mesh(new BoxGeometry(9, 10, 1), night > 0.5 ? '#ffd970' : '#bfe3f5', -w / 2 + ((i + 0.5) * w) / n, 13 + e * 20, z + d / 2, 1))
}

/** A robot arm. `pose` sets shoulder, elbow and wrist in radians. */
function arm(color: string) {
  const g = new Group()
  g.add(tube(13, 15, 8, DARK), tube(9, 10, 14, color, 0, 8, 0))
  const joints: Group[] = []
  let parent = new Group()
  parent.position.y = 26
  g.add(parent)
  for (const l of [40, 34, 13]) {
    const hub = mesh(new CylinderGeometry(8.5, 8.5, 17, 20).rotateX(Math.PI / 2), DARK)
    parent.add(hub, mesh(new CylinderGeometry(6, 7, l, 18), color, 0, l / 2, 0))
    joints.push(parent)
    const next = new Group()
    next.position.y = l
    parent.add(next)
    parent = next
  }
  const tip = parent
  const left = box(3, 10, 6, DARK, -6, 4, 0)
  const right = box(3, 10, 6, DARK, 6, 4, 0)
  tip.add(box(16, 4, 8, DARK), left, right)
  return {
    g, tip,
    pose: (...a: number[]) => joints.forEach((j, i) => (j.rotation.z = a[i])),
    grip: (open: number) => ((left.position.x = -4 - open * 4), (right.position.x = 4 + open * 4)),
  }
}

function humanoid(color: string) {
  const g = new Group()
  for (const k of [-6, 6]) g.add(box(9, 14, 6, DARK, k, 0, 0), box(8, 14, 7, LIGHT, k, 14, 0))
  g.add(box(24, 8, 12, DARK, 0, 28, 0), box(27, 24, 15, color, 0, 36, 0), box(13, 5, 9, DARK, 0, 60, 0))
  const head = new Group()
  head.position.y = 73
  head.add(ball(9.5, LIGHT), box(13, 7, 3, DARK, 0, -3, 8))
  g.add(head)
  const arms = [-1, 1].map((k) => {
    const a = new Group()
    a.position.set(k * 17.5, 56, 0)
    a.rotation.z = k * 0.18
    a.add(ball(6, LIGHT), box(7, 20, 7, LIGHT, 0, -22, 0))
    const f = new Group()
    f.position.y = -22
    f.rotation.x = -1.4
    f.add(box(6.4, 19, 6.4, color, 0, -19, 0), ball(4.6, DARK, 0, -21, 0))
    a.add(f)
    g.add(a)
    return a
  })
  return { g, head, arms }
}

class Path extends Curve<Vector3> {
  constructor(private f: (t: number, v: Vector3) => Vector3) {
    super()
  }
  getPoint(t: number, v = new Vector3()) {
    return this.f(t, v)
  }
}

const SCENES: Record<string, Build> = {
  'agile-robots': (g, animate) => {
    hall(g, 190, 46, 58, BLUE)
    const man = humanoid(BLUE)
    g.add(at(man.g, -50, 0, 46, 0.3), box(74, 26, 28, '#dfe6ea', 30, 0, 56))
    const a = arm(ORANGE)
    g.add(at(a.g, 78, 0, 18, 0.4))
    const part = tube(6, 6, 8, YELLOW, 0, 0, 0)
    g.add(tube(8, 8, 6, YELLOW, 12, 26, 60), tube(5, 5, 10, YELLOW, 12, 26, 60), tube(8, 8, 6, ORANGE, 34, 26, 62), part)
    animate((t) => {
      const s = Math.sin(t * 1.1)
      a.g.rotation.y = 0.7 + s * 0.35
      a.pose(0.25 + s * 0.12, 1.25 + s * 0.1, 1.15)
      man.head.rotation.y = Math.sin(t * 0.7) * 0.5
      man.arms.forEach((m, i) => (m.rotation.x = -0.15 - Math.max(0, Math.sin(t * 1.3 + i * 2.4)) * 0.7))
      part.position.set(50, 30 + Math.abs(s) * 10, 60)
    })
  },

  'franka-robotics': (g, animate) => {
    hall(g, 160, 42, 48, '#e6edf1')
    // The arm works at a kitchen table, the kind of everyday task labs train it on.
    g.add(box(120, 5, 66, WOOD, 0, 26, 34))
    for (const [x, z] of [[-54, 8], [54, 8], [-54, 60], [54, 60]]) g.add(box(6, 26, 6, WOOD, x, 0, z))
    const a = arm(LIGHT)
    g.add(at(a.g, -26, 31, 26))
    const cup = new Group()
    cup.add(tube(8, 6.5, 14, BLUE), mesh(new TorusGeometry(4.5, 1.4, 8, 18), BLUE, 9, 8, 0))
    g.add(at(cup, 34, 31, 46), tube(13, 13, 1.5, '#ffffff', 34, 31, 46), tube(12, 9, 8, YELLOW, -2, 31, 54))
    const eggs = [0, 1, 2].map((i) => ball(4.2, '#fff3d6', -6 + i * 5, 41, 53 + (i % 2) * 4))
    g.add(...eggs)
    const held = ball(4.2, '#fff3d6')
    a.tip.add(held)
    held.position.y = 13
    animate((t) => {
      const s = (1 - Math.cos(t * 0.8)) / 2
      a.g.rotation.y = -0.5 + s * 0.6
      a.pose(-0.45 - s * 0.2, -1.35 + s * 0.15, -1.1 + s * 0.2)
      a.grip(0.15)
    })
  },

  filics: (g, animate) => {
    hall(g, 170, 40, 46, GREEN)
    const pallet = (colors: string[], layers: number, carried: boolean) => {
      const p = new Group()
      if (carried) for (const k of [-15, 15]) p.add(box(9, 5, 62, DARK, k, 0, 0), box(9.4, 2, 14, YELLOW, k, 4, 24))
      const load = new Group()
      for (const k of [-24, 0, 24]) load.add(box(5, 8, 50, '#c99b62', k, 0, 0))
      load.add(box(54, 3, 52, WOOD, 0, 8, 0))
      let i = 0
      for (let y = 0; y < layers; y++)
        for (const x of [-13, 13]) for (const z of [-13, 13]) if (y < layers - 1 || x < 0 || z < 0) load.add(box(24, 17, 24, colors[i++ % colors.length], x, 11 + y * 17.4, z))
      load.position.y = carried ? 7 : 0
      p.add(load)
      return p
    }
    g.add(at(pallet([BLUE, '#e9f3f8', ORANGE, YELLOW], 2, false), 66, 0, -10))
    const moving = pallet([ORANGE, YELLOW, '#fff3d6', BLUE], 3, true)
    g.add(moving)
    for (let i = 0; i < 9; i++) g.add(box(9, 0.6, 3, ORANGE, -76 + i * 17, 0, 88))
    animate((t) => {
      // Out, sideways, back: it never turns, because it can drive in any direction.
      const u = (t * 0.16) % 1
      const leg = Math.floor(u * 4)
      const f = u * 4 - leg
      const e = f * f * (3 - 2 * f)
      const x = leg === 0 ? e : leg === 1 ? 1 : leg === 2 ? 1 - e : 0
      const z = leg === 1 ? e : leg === 2 ? 1 : leg === 3 ? 1 - e : 0
      moving.position.set(-62 + x * 66, 0, 2 + z * 48)
    })
  },

  sitegeist: (g, animate) => {
    // A worn bridge pier with its reinforcing steel showing.
    const concrete = '#c9cfcf'
    g.add(box(190, 18, 60, concrete, 0, 92, -50), box(190, 5, 64, '#6f7f8a', 0, 110, -50))
    for (const x of [-66, 66]) g.add(box(26, 92, 46, concrete, x, 0, -50))
    for (let i = 0; i < 7; i++) g.add(box(2.2, 54, 2.2, '#b5552b', 57 + i * 3, 22, -25))
    for (let i = 0; i < 5; i++) g.add(box(24, 2, 2, '#b5552b', 66, 28 + i * 11, -24))
    const robot = new Group()
    robot.add(box(46, 12, 30, ORANGE, 0, 7, 0), box(50, 9, 8, DARK, 0, 0, -13), box(50, 9, 8, DARK, 0, 0, 13))
    const a = arm(YELLOW)
    a.g.position.y = 18
    a.g.rotation.y = 0.68
    robot.add(a.g)
    g.add(robot)
    const chips = Array.from({ length: 14 }, (_, i) => box(3 + (i % 3), 3, 3, concrete))
    g.add(...chips)
    for (let i = 0; i < 9; i++) g.add(box(7 + (i % 3) * 3, 5, 7, concrete, 48 + ((i * 17) % 44), 0, -12 + ((i * 11) % 18)))
    for (const x of [-60, -30]) g.add(mesh(new ConeGeometry(6, 18, 18), ORANGE, x, 9, 70), box(15, 2, 15, ORANGE, x, 0, 70))
    animate((t) => {
      robot.position.set(18, 0, 14 + Math.sin(t * 0.3) * 6)
      a.pose(-0.2 + Math.sin(t * 0.9) * 0.15, -0.95 + Math.sin(t * 1.3) * 0.2, -0.2)
      chips.forEach((c, i) => {
        const u = (t * 0.9 + i / chips.length) % 1
        c.position.set(60 - u * (18 + (i % 5) * 8), 58 - 58 * u * u + 14 * u, -16 + u * (14 + (i % 4) * 9))
        c.rotation.set(t * 3 + i, t * 2, 0)
      })
    })
  },

  'proxima-fusion': (g, animate) => {
    hall(g, 205, 44, 46, '#8e7cc3')
    const ring = new Group()
    ring.position.set(0, 34, 34)
    g.add(ring)
    const R = 57
    const N = 5
    // A stellarator's plasma twists as it goes around, and the magnets follow it.
    const nu = 220
    const nv = 22
    const pos: number[] = []
    const idx: number[] = []
    for (let i = 0; i <= nu; i++) {
      const a = (i / nu) * Math.PI * 2
      const r = R + 6 * Math.cos(N * a)
      const w = (N * a) / 2
      for (let j = 0; j <= nv; j++) {
        const b = (j / nv) * Math.PI * 2
        const ex = 15 * Math.cos(b)
        const ey = 7.5 * Math.sin(b)
        const x = ex * Math.cos(w) - ey * Math.sin(w)
        pos.push((r + x) * Math.cos(a), ex * Math.sin(w) + ey * Math.cos(w) + 6 * Math.sin(N * a), (r + x) * Math.sin(a))
        if (i < nu && j < nv) {
          const p = i * (nv + 1) + j
          idx.push(p, p + 1, p + nv + 1, p + nv + 1, p + 1, p + nv + 2)
        }
      }
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const glow = mat(PINK, 1.01, DoubleSide)
    ring.add(new Mesh(geo, glow))
    for (let i = 0; i < 30; i++) {
      const a = ((i + 0.5) / 30) * Math.PI * 2
      const r = R + 6 * Math.cos(N * a)
      const coil = new Path((t, v) => {
        const b = t * Math.PI * 2
        const d = 20 + 2.5 * Math.cos(3 * b + i)
        const w = 3.4 * Math.sin(2 * b + i * 1.1)
        const x = r + d * Math.cos(b)
        return v.set(x * Math.cos(a) - w * Math.sin(a), d * Math.sin(b) + 4 * Math.sin(N * a), x * Math.sin(a) + w * Math.cos(a))
      })
      ring.add(mesh(new TubeGeometry(coil, 36, 2.3, 7, true), i % 5 ? '#5d6f86' : YELLOW))
    }
    const sparks = Array.from({ length: 10 }, () => mesh(new SphereGeometry(3.2, 10, 8), '#ffffff', 0, 0, 0, 1.01))
    ring.add(...sparks)
    for (let i = 0; i < 8; i++) g.add(tube(3, 4, 14, DARK, Math.cos(i * 0.785 + 0.2) * R, 0, 34 + Math.sin(i * 0.785 + 0.2) * R))
    animate((t) => {
      glow.emissiveIntensity = 0.45 + night * 0.6 + Math.sin(t * 2.2) * 0.12
      sparks.forEach((s, i) => {
        const a = t * 0.9 + (i / sparks.length) * Math.PI * 2
        const w = (N * a) / 2
        const x = R + 6 * Math.cos(N * a) + 14 * Math.cos(w)
        s.position.set(x * Math.cos(a), 14 * Math.sin(w) + 6 * Math.sin(N * a), x * Math.sin(a))
      })
    })
  },

  kiutra: (g, animate) => {
    hall(g, 150, 42, 44, '#cfe6f5')
    // The inside of a cryostat: gold plates on rods, colder with every floor down.
    const frame = '#5d6f86'
    for (const [x, z] of [[-44, -14], [44, -14], [-44, 66], [44, 66]]) g.add(box(6, 132, 6, frame, x, 0, z))
    g.add(box(96, 7, 88, frame, 0, 130, 26))
    const tower = new Group()
    tower.position.set(0, 0, 26)
    const radii = [34, 30, 25, 20, 14]
    radii.forEach((r, i) => {
      const y = 116 - i * 22
      tower.add(tube(r, r, 3.5, GOLD, 0, y, 0))
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + i * 0.3
        tower.add(tube(1.3, 1.3, i ? 22 : 14, GOLD, Math.cos(a) * r * 0.8, y, Math.sin(a) * r * 0.8))
      }
    })
    const chip = box(9, 9, 9, BLUE, 0, 15, 0)
    tower.add(chip)
    g.add(tower)
    for (let i = 0; i < 9; i++) g.add(mesh(new SphereGeometry(9 + (i % 3) * 4, 14, 10), '#ffffff', -78 + i * 19.5, 2, 82 + (i % 2) * 6))
    const flakes = Array.from({ length: 22 }, () => mesh(new BoxGeometry(2.4, 2.4, 2.4), '#ffffff', 0, 0, 0, 1))
    g.add(...flakes)
    animate((t) => {
      chip.rotation.y = t * 0.8
      flakes.forEach((f, i) => {
        const u = (t * 0.11 + i * 0.618) % 1
        f.position.set(Math.sin(i * 2.4 + t * 0.4) * 88, 120 * (1 - u), 20 + Math.cos(i * 1.7) * 66)
        f.rotation.set(t + i, t, 0)
      })
    })
  },
}

export const hasScene = (id: string) => id in SCENES

export type Scene = { company: Company; group: Group; tick: Tick }

export function buildScene(company: Company, plotColor: MeshLambertMaterial): Scene {
  const ticks: Tick[] = []
  const group = new Group()
  const [x, y] = company.plot ?? company.xy
  group.position.set(x, 1, -y)
  group.rotation.y = YAW
  const plate = new Mesh(new BoxGeometry(HALF * 2, 5, HALF * 2), plotColor)
  plate.position.y = 2.5
  plate.receiveShadow = true
  const inside = new Group()
  inside.position.y = 5
  group.add(plate, inside)
  SCENES[company.id](inside, (f) => ticks.push(f))
  const tick = (t: number) => ticks.forEach((f) => f(t))
  tick(0)
  return { company, group, tick }
}

/** One small dog hides on the map. It moves every Monday. */
export function dachshund() {
  const g = new Group()
  const coat = '#b5652b'
  g.add(mesh(new CylinderGeometry(4.2, 4.2, 26, 16).rotateZ(Math.PI / 2), coat, 0, 9, 0), ball(4.2, coat, -13, 9, 0), ball(4.4, coat, 13, 10, 0))
  for (const x of [-11, 11]) for (const z of [-2.6, 2.6]) g.add(box(2.4, 6, 2.4, DARK, x, 0, z))
  const head = new Group()
  head.position.set(17, 16, 0)
  head.add(ball(4.6, coat), mesh(new CylinderGeometry(1.6, 2.6, 9, 12).rotateZ(-Math.PI / 2), coat, 6, -1, 0), ball(1.5, DARK, 11, -0.8, 0))
  for (const z of [-4.4, 4.4]) head.add(box(4, 9, 1.6, '#7c3f17', -1.5, -7, z))
  const scarf = mesh(new TorusGeometry(4.2, 1.5, 8, 18), BLUE, 13, 12, 0)
  scarf.rotation.y = Math.PI / 2
  const tail = mesh(new CylinderGeometry(0.6, 1.2, 10, 8), coat, -18, 14, 0)
  g.add(head, scarf, tail)
  g.scale.setScalar(1.5)
  return { group: g, tick: (t: number) => ((tail.rotation.z = 0.6 + Math.sin(t * 9) * 0.35), (head.rotation.y = Math.sin(t * 0.8) * 0.5)) }
}

export const plotPaint = () => new MeshLambertMaterial({ color: new Color('#fdfdf8') })
