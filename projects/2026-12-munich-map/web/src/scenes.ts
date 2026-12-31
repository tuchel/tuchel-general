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
  quantumdiamonds: (g, animate) => {
    hall(g, 170, 42, 44, '#d9e6ee')
    // A diamond hovers over a chip and finds the spot where current leaks.
    g.add(box(118, 6, 100, DARK, 0, 0, 32), box(104, 3, 86, GREEN, 0, 6, 32))
    for (let i = 0; i < 11; i++) for (const [x, z, w, d] of [[-50 + i * 10, 80, 4, 12], [-50 + i * 10, -16, 4, 12]]) g.add(box(w, 4, d, GOLD, x, 3, z))
    const blocks: [number, number, number, number][] = [[-34, 10, 26, 24], [0, 6, 30, 16], [34, 14, 24, 32], [-30, 48, 34, 30], [8, 44, 28, 40], [38, 54, 18, 28]]
    for (const [x, z, w, d] of blocks) g.add(box(w, 4, d, '#2c4a5e', x, 9, z), box(w - 8, 1, 2, YELLOW, x, 13, z), box(2, 1, d - 8, YELLOW, x, 13, z))
    const fault = ball(4.5, PINK, 38, 15, 54)
    fault.material = mat(PINK, 1.02)
    const gem = new Group()
    const ice = mat('#9fe3f2', 1.01)
    const facet = (geo: BufferGeometry, y: number) => {
      const f = geo.toNonIndexed()
      f.computeVertexNormals()
      const m = new Mesh(f, ice)
      m.position.y = y
      m.castShadow = true
      gem.add(m)
    }
    facet(new CylinderGeometry(15, 27, 11, 8), 35.5)
    facet(new CylinderGeometry(27, 2, 30, 8), 15)
    g.add(gem)
    const beam = mesh(new CylinderGeometry(1.6, 1.6, 74, 10), '#4dff7a', 0, 0, 0, 1.01)
    const head = box(34, 14, 34, '#ffffff')
    g.add(beam, head, box(8, 128, 8, '#5d6f86', -72, 0, 32), box(8, 128, 8, '#5d6f86', 72, 0, 32))
    const rail = box(150, 8, 10, '#5d6f86', 0, 128, 0)
    g.add(rail)
    animate((t) => {
      const x = Math.sin(t * 0.5) * 42
      const z = 32 + Math.sin(t * 0.31) * 26
      gem.position.set(x, 18, z)
      gem.rotation.y = t * 0.5
      beam.position.set(x, 94, z)
      head.position.set(x, 122, z)
      rail.position.z = z
      const near = Math.max(0, 1 - Math.hypot(x - 38, z - 54) / 34)
      fault.scale.setScalar(0.8 + near * 1.6 + Math.sin(t * 9) * 0.1 * near)
    })
  },

  'isar-aerospace': (g, animate) => {
    hall(g, 180, 48, 46, '#e6edf1')
    g.add(tube(44, 50, 8, '#9aa7b1', 0, 0, 34), tube(26, 26, 1, DARK, 0, 8, 34))
    const tower = new Group()
    for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) tower.add(box(3, 150, 3, BLUE, x, 0, z))
    for (let y = 14; y < 150; y += 22) tower.add(box(21, 3, 21, BLUE, 0, y, 0))
    g.add(at(tower, -46, 0, 34))
    const hold = box(26, 4, 6, YELLOW, -26, 96, 34)
    g.add(hold)
    const rocket = new Group()
    rocket.add(tube(10, 10, 92, '#ffffff', 0, 10, 0), tube(10.2, 10.2, 7, DARK, 0, 72, 0), tube(10.3, 10.3, 5, BLUE, 0, 28, 0), mesh(new ConeGeometry(10, 26, 28), '#ffffff', 0, 115, 0))
    for (let i = 0; i < 8; i++) rocket.add(mesh(new ConeGeometry(3, 8, 12), DARK, Math.cos(i * 0.785) * 6.6, 6, Math.sin(i * 0.785) * 6.6))
    rocket.add(mesh(new ConeGeometry(3, 8, 12), DARK, 0, 6, 0))
    const flame = mesh(new ConeGeometry(9, 46, 18).rotateX(Math.PI), ORANGE, 0, -20, 0, 1.02)
    const core = mesh(new ConeGeometry(5, 30, 14).rotateX(Math.PI), '#fff3b0', 0, -12, 0, 1.02)
    rocket.add(flame, core)
    g.add(rocket)
    const smoke = Array.from({ length: 16 }, (_, i) => mesh(new SphereGeometry(9 + (i % 4) * 2.5, 12, 9), '#ffffff'))
    g.add(...smoke)
    for (const x of [62, 82]) g.add(ball(13, '#ffffff', x, 17, 60), tube(3, 3, 10, DARK, x, 0, 60))
    animate((t) => {
      const u = ((t + 5) / 15) % 1
      const up = Math.max(0, (u - 0.38) / 0.34)
      const fly = Math.min(1, up)
      const roll = Math.max(0, (u - 0.78) / 0.2)
      const fire = u > 0.34 && u < 0.73
      rocket.visible = u < 0.72 || u > 0.78
      rocket.position.set(0, u > 0.78 ? 8 : 8 + 330 * fly * fly, u > 0.78 ? -40 + 74 * Math.min(1, roll) : 34)
      rocket.scale.setScalar(u > 0.78 ? 1 : 1 - Math.max(0, fly - 0.75) * 3.6)
      flame.visible = core.visible = fire
      flame.scale.y = 1 + Math.sin(t * 31) * 0.14
      hold.position.x = -26 - Math.min(1, Math.max(0, (u - 0.28) * 12)) * 16 + (u > 0.94 ? 16 : 0)
      smoke.forEach((s, i) => {
        const v = Math.min(1, Math.max(0, (u - 0.33 - (i % 5) * 0.012) / 0.32))
        const a = i * 2.4
        const r = 12 + v * (46 + (i % 3) * 12)
        s.visible = v > 0 && v < 1
        s.position.set(Math.cos(a) * r, 8 + v * 8, 34 + Math.sin(a) * r * 0.75)
        s.scale.setScalar(Math.sin(v * Math.PI) * 1.25 + 0.01)
      })
    })
  },

  'exploration-company': (g, animate) => {
    // The capsule comes home under parachutes and lands in the sea.
    const sea = box(200, 5, 200, '#2b8ec4')
    g.add(sea)
    const waves = Array.from({ length: 22 }, (_, i) => box(16 + (i % 3) * 8, 1, 2.5, '#bfe6f5', 0, 5, -88 + i * 8.4))
    g.add(...waves)
    const boat = new Group()
    boat.add(box(66, 13, 24, ORANGE, 0, 0, 0), box(68, 3, 26, '#ffffff', 0, 12, 0), box(22, 17, 18, '#ffffff', -14, 15, 0), box(23, 5, 19, DARK, -14, 22, 0), tube(1.2, 1.2, 26, DARK, -14, 32, 0))
    const boom = new Group()
    boom.add(box(4, 44, 4, YELLOW))
    boom.position.set(18, 14, 0)
    boom.rotation.z = -0.7
    boat.add(boom)
    g.add(boat)
    const craft = new Group()
    const capsule = new Group()
    capsule.add(tube(11, 27, 32, '#ffffff', 0, 5, 0), tube(27, 22, 6, DARK, 0, 0, 0), tube(11, 11, 4, DARK, 0, 37, 0))
    for (let i = 0; i < 6; i++) capsule.add(mesh(new SphereGeometry(3.6, 12, 10), BLUE, Math.sin(i * 1.047) * 19.5, 22, Math.cos(i * 1.047) * 19.5))
    const chutes = new Group()
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.4
      const x = Math.cos(a) * 34
      const z = Math.sin(a) * 34
      const top = mesh(new SphereGeometry(30, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.46), i ? ORANGE : '#ffffff', x, 104, z)
      top.material = mat(i ? ORANGE : '#ffffff', 0.5, DoubleSide)
      chutes.add(top)
      for (let k = 0; k < 4; k++) {
        const b = k * 1.571
        const from = new Vector3(0, 40, 0)
        const to = new Vector3(x + Math.cos(b) * 28, 107, z + Math.sin(b) * 28)
        const line = mesh(new CylinderGeometry(0.5, 0.5, from.distanceTo(to), 5), DARK)
        line.position.copy(from).add(to).multiplyScalar(0.5)
        line.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize())
        chutes.add(line)
      }
    }
    craft.add(capsule, chutes)
    g.add(craft)
    const rings = [0, 1].map(() => mesh(new TorusGeometry(26, 1.6, 6, 40).rotateX(Math.PI / 2), '#ffffff', 10, 6, 16))
    g.add(...rings)
    animate((t) => {
      const u = ((t + 4) / 16) % 1
      const down = Math.min(1, u / 0.55)
      const wet = Math.max(0, (u - 0.55) / 0.45)
      craft.position.set(10 + Math.sin(t * 0.7) * 5 * (1 - down), 3 + 150 * (1 - down) + (wet ? Math.sin(t * 2) * 1.6 : 0), 16)
      craft.rotation.z = Math.sin(t * 0.9) * (wet ? 0.05 : 0.09)
      craft.scale.setScalar(Math.min(1, u * 14, (1 - u) * 14 + 0.001))
      const fold = 1 - Math.min(1, wet * 3)
      chutes.visible = fold > 0.02
      chutes.scale.set(1, Math.max(0.02, fold), 1)
      rings.forEach((r, i) => {
        const v = Math.min(1, Math.max(0, wet * 2.6 - i * 0.35))
        r.visible = v > 0 && v < 1
        r.scale.setScalar(0.8 + v * 1.7)
      })
      boat.position.set(-88 + 28 * Math.min(1, wet * 1.6), 3 + Math.sin(t * 1.5) * 1.3, 62 - 14 * Math.min(1, wet * 1.6))
      boat.rotation.set(0, 0.35, Math.sin(t * 1.2) * 0.03)
      waves.forEach((w, i) => (w.position.x = ((i * 53 + t * (5 + (i % 3) * 2)) % 170) - 85))
    })
  },

  ororatech: (g, animate) => {
    // A satellite passes over a forest and reports the fire below it.
    g.add(box(200, 3, 200, '#7fb069'), mesh(new ConeGeometry(48, 58, 7), '#8d9aa0', -52, 30, -58), mesh(new ConeGeometry(17, 21, 7), '#ffffff', -52, 49, -58), mesh(new ConeGeometry(38, 40, 7), '#9caab0', 8, 20, -72))
    const trees = [[-80, 0], [-62, 22], [-84, 44], [-52, 54], [-70, 78], [-30, 82], [-26, 34], [-40, 6], [-8, 60], [-4, 14], [12, 86], [30, -14], [60, -40], [84, -22], [86, 14], [40, 84], [66, 80], [88, 60], [-14, -18], [34, -52]]
    trees.forEach(([x, z], i) => g.add(tube(2, 2.4, 8, '#7a4a25', x, 3, z), mesh(new ConeGeometry(10 + (i % 3) * 2, 26 + (i % 4) * 5, 8), i % 3 ? GREEN : '#23794a', x, 24 + (i % 4) * 2.5, z)))
    const fire = Array.from({ length: 7 }, (_, i) => mesh(new ConeGeometry(6 + (i % 3) * 2.5, 20 + (i % 3) * 9, 8), i % 2 ? ORANGE : '#e4502e', 48 + Math.cos(i * 2.4) * 15, 14, 34 + Math.sin(i * 2.4) * 15, 1.02))
    g.add(...fire)
    const smoke = Array.from({ length: 7 }, (_, i) => mesh(new SphereGeometry(5 + (i % 3) * 2, 10, 8), '#9fb0ba'))
    g.add(...smoke)
    const ring = mesh(new TorusGeometry(31, 2.4, 8, 48).rotateX(Math.PI / 2), PINK, 48, 6, 34, 1.02)
    g.add(ring)
    const sat = new Group()
    sat.add(box(16, 24, 16, '#ffffff', 0, -12, 0), box(17, 5, 17, GOLD, 0, 3, 0), tube(5, 6, 8, DARK, 0, -20, 0))
    for (const k of [-1, 1]) {
      sat.add(box(34, 1.6, 15, BLUE, k * 27, 0, 0))
      for (const e of [-9, 0, 9]) sat.add(box(1, 2, 15.4, '#cfe6f5', k * 27 + e, 0, 0))
    }
    g.add(sat)
    const rays = [-1, 0, 1].map(() => mesh(new CylinderGeometry(0.9, 0.9, 1, 6), YELLOW, 0, 0, 0, 1.02))
    g.add(...rays)
    const up = new Vector3(0, 1, 0)
    animate((t) => {
      const s = Math.sin(t * 0.35)
      const p = new Vector3(s * 88, 150 + Math.cos(t * 0.7) * 5, 14 + s * 20)
      sat.position.copy(p)
      sat.rotation.set(0, 0.5, -s * 0.25)
      rays.forEach((r, i) => {
        const q = new Vector3(p.x + (i - 1) * 24, 5, p.z)
        const d = q.clone().sub(p)
        r.scale.y = d.length()
        r.position.copy(p).add(q).multiplyScalar(0.5)
        r.quaternion.setFromUnitVectors(up, d.normalize())
      })
      const seen = Math.max(0, 1 - Math.abs(p.x - 48) / 36)
      ring.visible = seen > 0
      ring.scale.setScalar(0.85 + ((t * 0.9) % 1) * 0.35)
      fire.forEach((f, i) => f.scale.set(1, 0.8 + Math.abs(Math.sin(t * (4 + (i % 3)) + i)) * 0.5, 1))
      smoke.forEach((m, i) => {
        const v = (t * 0.14 + i / smoke.length) % 1
        m.position.set(48 + v * 30 + Math.sin(i * 2) * 8, 30 + v * 72, 34 - v * 14)
        m.scale.setScalar(0.4 + Math.sin(v * Math.PI) * 1.1)
      })
    })
  },

  orbem: (g, animate) => {
    hall(g, 180, 42, 44, '#d5ede9')
    // Eggs ride through a scanner, and the screen shows what is inside each one.
    g.add(box(190, 14, 34, DARK, 0, 0, 40), box(192, 3, 28, '#c9d5dc', 0, 14, 40))
    const scanner = mesh(new TorusGeometry(33, 15, 18, 44).rotateY(Math.PI / 2), '#ffffff', 0, 47, 40)
    const light = mesh(new TorusGeometry(20, 1.8, 8, 40).rotateY(Math.PI / 2), '#39d0c0', 0, 47, 40, 1.02)
    g.add(scanner, light, box(46, 12, 70, '#e6edf1', 0, 0, 40))
    const eggs = Array.from({ length: 9 }, () => {
      const e = mesh(new SphereGeometry(9, 18, 14), '#f3d9b8')
      e.scale.set(1, 1.28, 1)
      const mark = mesh(new TorusGeometry(8.4, 1.3, 6, 24).rotateX(Math.PI / 2), '#39d0c0', 0, 3, 0, 1)
      e.add(mark)
      g.add(e)
      return { e, mark }
    })
    // The picture on the screen: a chick curled up in its shell.
    const screen = new Group()
    screen.add(box(74, 58, 5, DARK, 0, 0, 0), box(66, 50, 1, '#12303a', 0, 4, 3))
    const shell = mesh(new TorusGeometry(17, 1.5, 8, 36), '#39d0c0', 0, 29, 4.5, 1.02)
    shell.scale.y = 1.22
    const chick = new Group()
    chick.add(ball(9.5, YELLOW, 0, -3, 0), ball(6.4, YELLOW, 4, 8, 0), mesh(new ConeGeometry(2, 5, 8).rotateZ(-Math.PI / 2), ORANGE, 12, 7, 0), ball(1.2, DARK, 6, 9, 5.6))
    chick.position.set(-1, 28, 4)
    chick.scale.z = 0.35
    screen.add(shell, chick, box(5, 34, 5, DARK, -22, -34, 0), box(5, 34, 5, DARK, 22, -34, 0))
    g.add(at(screen, 56, 47, -14, 0.1))
    animate((t) => {
      eggs.forEach(({ e, mark }, i) => {
        const x = ((t * 15 + i * 21) % 189) - 94.5
        e.position.set(x, 29, 40)
        mark.visible = x > 4
      })
      const beat = (t * 15) % 21
      light.scale.setScalar(1 + (beat < 5 ? 0.12 : 0))
      chick.scale.set(1, 1 + Math.sin(t * 3) * 0.05, 0.35)
      chick.rotation.z = Math.sin(t * 1.1) * 0.12
    })
  },

  'menlo-systems': (g, animate) => {
    hall(g, 180, 42, 44, '#e3e9f7')
    // A frequency comb: many colors of light, spaced as evenly as the marks on a ruler.
    g.add(box(196, 10, 76, '#46586a', 0, 0, 38), box(192, 2, 72, '#2a3947', 0, 10, 38))
    for (let i = 0; i < 12; i++) for (const z of [8, 68]) g.add(tube(1.3, 1.3, 1, '#8fa3b5', -88 + i * 16, 12, z))
    g.add(box(42, 26, 34, '#ffffff', -72, 12, 38), box(42.6, 5, 34.6, BLUE, -72, 20, 38), tube(3, 3, 6, DARK, -72, 38, 38))
    const N = 25
    const teeth = Array.from({ length: N }, (_, i) => {
      const u = i / (N - 1)
      const c = `#${new Color().setHSL(0.02 + u * 0.76, 0.95, 0.56).getHexString()}`
      const h = 26 + 62 * Math.exp(-(((u - 0.5) / 0.3) ** 2))
      const m = mesh(new BoxGeometry(2.7, 1, 10), c, -36 + i * 5.2, 12, 38, 1.02)
      g.add(m)
      return { m, h }
    })
    g.add(box(136, 3, 9, YELLOW, 27, 12, 62))
    for (let i = 0; i < N; i++) g.add(box(0.9, 1, i % 5 ? 4 : 8, DARK, -36 + i * 5.2, 14.6, 62))
    const pulses = Array.from({ length: 5 }, () => mesh(new SphereGeometry(3, 12, 10), '#ffffff', 0, 25, 38, 1.02))
    g.add(...pulses)
    // The clock that such a ruler makes possible.
    const clock = new Group()
    clock.add(mesh(new CylinderGeometry(20, 20, 6, 40).rotateX(Math.PI / 2), '#ffffff'), mesh(new TorusGeometry(20, 2.4, 8, 44), BLUE, 0, 0, 1))
    for (let i = 0; i < 12; i++) clock.add(mesh(new BoxGeometry(1.6, 1.6, 1), DARK, Math.sin(i * 0.5236) * 16, Math.cos(i * 0.5236) * 16, 3.4))
    const hands = [14, 9].map((l, i) => {
      const p = new Group()
      p.add(mesh(new BoxGeometry(i ? 2.6 : 1.7, l, 1.2).translate(0, l / 2, 0), i ? DARK : ORANGE, 0, 0, 4 + i))
      clock.add(p)
      return p
    })
    g.add(at(clock, 58, 74, -22, 0.1), box(5, 60, 5, DARK, 58, 0, -26))
    animate((t) => {
      teeth.forEach(({ m, h }, i) => {
        m.scale.y = h * (0.94 + Math.sin(t * 2.6 - i * 0.42) * 0.06)
        m.position.y = 12 + m.scale.y / 2
      })
      pulses.forEach((p, i) => {
        const u = (t * 0.45 + i / pulses.length) % 1
        p.position.x = -50 + u * 146
        p.scale.setScalar(u < 0.94 ? 1 : (1 - u) * 16)
      })
      hands[0].rotation.z = -Math.floor(t * 2) * (Math.PI / 30)
      hands[1].rotation.z = -t * 0.02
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
