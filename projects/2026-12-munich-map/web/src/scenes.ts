import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, Curve, CylinderGeometry, DoubleSide, Group, Mesh, MeshLambertMaterial, RingGeometry, SphereGeometry,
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
  reverion: (g, animate) => {
    // Biogas becomes power. When the sun makes too much power, the same machine runs backwards and makes gas.
    g.add(box(200, 3, 200, '#8fc07a'), box(120, 1.5, 84, '#d6dde2', 34, 3, 34))
    const domes = [[-58, -48, 40], [30, -56, 32]].map(([x, z, r]) => {
      g.add(tube(r, r, 22, '#3f7d57', x, 3, z), tube(r + 1.5, r + 1.5, 3, '#ffffff', x, 24, z))
      const d = mesh(new SphereGeometry(r, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#e9efe6', x, 26, z)
      g.add(d)
      return d
    })
    const cow = (x: number, z: number, turn: number) => {
      const c = new Group()
      c.add(box(18, 10, 9, '#ffffff', 0, 7, 0), box(6, 6, 9.4, DARK, 3, 11, 0), box(5, 5, 9.4, DARK, -6, 8, 0), box(7, 7, 6, '#ffffff', 12, 12, 0), box(2.5, 4, 6.2, '#e8b7a5', 16, 12, 0))
      for (const k of [-7, 7]) for (const e of [-3, 3]) c.add(box(2, 7, 2, DARK, k, 0, e))
      g.add(at(c, x, 3, z, turn))
    }
    cow(-78, 40, 0.4)
    cow(-62, 74, -0.6)
    cow(-86, 84, 1.2)
    // The container with its stack of fuel cells.
    g.add(box(92, 34, 34, '#ffffff', 34, 4, 22), box(93, 4, 35, GREEN, 34, 34, 22), box(58, 24, 2, DARK, 26, 9, 39))
    const cells = Array.from({ length: 12 }, (_, i) => {
      const c = mesh(new BoxGeometry(3, 20, 2), ORANGE, 0.5 + i * 4.7, 21, 40.5, 1.02)
      g.add(c)
      return c
    })
    const pipe = new Path((t, v) => v.set(-34 + t * 24, 12 + Math.sin(t * Math.PI) * 5, -30 + t * 52))
    g.add(mesh(new TubeGeometry(pipe, 24, 3.4, 10), '#f2f5f7'))
    // Power line to a house, and the sun that turns the flow around.
    for (const x of [92, 60]) g.add(box(2.4, 58, 2.4, WOOD, x, 3, x === 92 ? 24 : 84), box(16, 2, 2, WOOD, x, 54, x === 92 ? 24 : 84))
    g.add(box(34, 20, 26, '#fff3d6', 24, 3, 82), mesh(new ConeGeometry(27, 15, 4).rotateY(Math.PI / 4), '#c5533a', 24, 30.5, 82))
    const windows = [-9, 9].map((k) => box(8, 8, 1, YELLOW, 24 + k, 9, 95.4))
    windows.forEach((w) => (w.material = mat(YELLOW, 1.02)))
    g.add(...windows)
    const wire = new Path((t, v) => (t < 0.4 ? v.set(80 + t * 30, 40 + t * 36, 22 + t * 5) : t < 0.75 ? v.set(92 - ((t - 0.4) / 0.35) * 32, 54.4 - Math.sin(((t - 0.4) / 0.35) * Math.PI) * 7, 24 + ((t - 0.4) / 0.35) * 60) : v.set(60 - ((t - 0.75) / 0.25) * 28, 54.4 - ((t - 0.75) / 0.25) * 22, 84)))
    g.add(mesh(new TubeGeometry(wire, 50, 0.8, 5), DARK))
    const sun = mesh(new SphereGeometry(15, 20, 14), YELLOW, 70, 130, -60, 1.02)
    g.add(sun)
    const bolts = Array.from({ length: 6 }, () => mesh(new SphereGeometry(3, 10, 8), YELLOW, 0, 0, 0, 1.02))
    const gas = Array.from({ length: 5 }, () => mesh(new SphereGeometry(4.4, 12, 10), '#57c785', 0, 0, 0, 1.02))
    g.add(...bolts, ...gas)
    const v = new Vector3()
    let flow = 0
    let last = 0
    animate((t) => {
      const back = Math.max(-1, Math.min(1, Math.sin(t * 0.42) * 3))
      const step = Math.min(0.1, Math.max(0, t - last))
      last = t
      flow -= back * step * 0.3
      const wrap = (n: number) => ((n % 1) + 1) % 1
      bolts.forEach((b, i) => b.position.copy(wire.getPoint(wrap(flow + i / 6), v)))
      gas.forEach((b, i) => b.position.copy(pipe.getPoint(wrap(flow + i / 5), v)).setY(v.y + 6))
      sun.scale.setScalar(Math.max(0.01, 0.5 + back * 0.5))
      sun.position.y = 100 + back * 34
      cells.forEach((c, i) => (c.scale.y = 0.72 + Math.sin(t * 5 + i * 0.6 * (back > 0 ? 1 : -1)) * 0.24))
      domes.forEach((d) => (d.scale.y = 0.62 + (Math.sin(t * 0.42 - 1.2) + 1) * 0.16))
      windows.forEach((w) => (w.visible = back < 0.4))
    })
  },

  'plim-robotics': (g, animate) => {
    // A living room. The robot brings tea.
    g.add(box(176, 4, 150, WOOD, 0, 0, -8), box(176, 92, 5, '#dcebf2', 0, 4, -84), box(5, 92, 150, '#eaf3f7', 88, 4, -8))
    g.add(tube(56, 56, 1.4, '#e98f6f', 6, 4, 4), tube(44, 44, 1.6, '#fff3d6', 6, 4, 4))
    g.add(box(44, 36, 2, '#8fd0ee', 22, 44, -81), box(2, 36, 3, '#ffffff', 22, 44, -80.4), box(48, 3, 4, '#ffffff', 22, 41, -80))
    g.add(box(26, 20, 2, YELLOW, -40, 56, -81), box(18, 12, 2.4, BLUE, -40, 60, -81))
    // Armchair, and the woman in it.
    const chair = new Group()
    chair.add(box(44, 15, 40, GREEN, 0, 3, 0), box(44, 46, 11, GREEN, 0, 3, -18), box(9, 27, 40, GREEN, -21, 3, 0), box(9, 27, 40, GREEN, 21, 3, 0))
    const lady = new Group()
    lady.add(box(20, 24, 13, PINK, 0, 18, -5), box(7, 7, 24, '#4c5f8a', -5, 18, 8), box(7, 7, 24, '#4c5f8a', 5, 18, 8), box(6, 17, 6, '#4c5f8a', -5, 3, 19), box(6, 17, 6, '#4c5f8a', 5, 3, 19))
    const face = new Group()
    face.position.set(0, 50, -4)
    face.add(ball(8, '#f0c7a4'), ball(8.6, '#e4e8ec', 0, 2.5, -2), ball(4, '#e4e8ec', 0, 11, -3), box(4, 3.4, 1, DARK, -3.6, -1, 7.4), box(4, 3.4, 1, DARK, 3.6, -1, 7.4))
    lady.add(face)
    const hand = new Group()
    hand.position.set(12, 40, -3)
    hand.add(box(5, 5, 20, PINK, 0, -3, 8), ball(3.4, '#f0c7a4', 0, 0, 20))
    lady.add(hand)
    chair.add(lady)
    g.add(at(chair, -34, 4, -44, 0.2))
    g.add(tube(2, 2, 66, DARK, -74, 4, -66), tube(9, 17, 17, YELLOW, -74, 66, -66), tube(9, 9, 2, DARK, -74, 4, -66))
    g.add(tube(13, 10, 14, '#c5533a', 72, 4, -66), ball(17, GREEN, 72, 32, -66), ball(12, '#23794a', 62, 44, -62), ball(11, GREEN, 81, 46, -68))
    // The robot: a wheeled base, a slim body and two arms with a tray.
    const bot = new Group()
    bot.add(tube(17, 19, 10, DARK, 0, 1, 0), tube(8, 14, 26, LIGHT, 0, 11, 0), box(26, 26, 15, '#ffffff', 0, 36, 0), box(16, 3, 1, BLUE, 0, 48, 8), tube(4, 4, 5, DARK, 0, 61, 0))
    const head = new Group()
    head.position.y = 75
    head.add(ball(11, '#ffffff'), box(17, 9, 4, DARK, 0, -4.5, 8))
    const eyes = [-4, 4].map((k) => mesh(new SphereGeometry(1.7, 10, 8), '#6fe0ff', k, 0.5, 10.4, 1.02))
    head.add(...eyes)
    bot.add(head)
    for (const k of [-1, 1]) bot.add(ball(5, DARK, k * 17, 57, 0), box(6, 17, 6, LIGHT, k * 17, 39, 0), box(5, 5, 23, LIGHT, k * 14, 36, 12))
    const tray = new Group()
    tray.position.set(0, 41, 26)
    tray.add(box(36, 2, 18, WOOD), tube(5, 4, 7, BLUE, -8, 2, 0), ball(6, '#ffffff', 8, 7, 0), box(4, 2, 2, '#ffffff', 15, 7, 0))
    bot.add(tray)
    g.add(bot)
    const steam = [0, 1, 2].map(() => ball(2, '#ffffff'))
    tray.add(...steam)
    animate((t) => {
      const u = (Math.sin(t * 0.45 - 1.2) + 1) / 2
      const e = u * u * (3 - 2 * u)
      bot.position.set(62 - e * 40, 5.6, 40 - e * 46)
      bot.rotation.y = -1.35 - 0.5 * (1 - e)
      head.rotation.set(0.06 * Math.sin(t * 1.4), Math.sin(t * 0.6) * 0.3, Math.sin(t * 0.9) * 0.09)
      eyes.forEach((o) => (o.scale.y = t % 3.4 < 0.14 ? 0.15 : 1))
      hand.rotation.x = -0.25 - e * 0.35 + Math.sin(t * 5) * 0.08 * (1 - e)
      face.rotation.y = 0.25 * Math.sin(t * 0.45)
      steam.forEach((m, i) => {
        const w = (t * 0.5 + i / 3) % 1
        m.position.set(-8 + Math.sin(t * 2 + i * 2) * 1.6, 11 + w * 17, 0)
        m.scale.setScalar(Math.sin(w * Math.PI) + 0.01)
      })
    })
  },

  tubulis: (g, animate) => {
    hall(g, 180, 42, 44, '#e9e2f2')
    // Antibodies carry a drug to a cancer cell and let go of it only there.
    const cell = new Group()
    cell.position.set(0, 50, 30)
    cell.add(ball(33, '#8d5fb0'))
    for (let i = 0; i < 26; i++) {
      const y = 1 - (i + 0.5) / 13
      const r = Math.sqrt(1 - y * y)
      const a = i * 2.4
      cell.add(ball(8.5 + (i % 3) * 1.6, i % 4 ? '#9b6cc0' : '#7d4fa0', r * Math.cos(a) * 30, y * 30, r * Math.sin(a) * 30))
    }
    g.add(cell, tube(26, 32, 5, DARK, 0, 0, 30), tube(2.4, 2.4, 18, DARK, 0, 3, 30))
    const up = new Vector3(0, 1, 0)
    const antibodies = Array.from({ length: 9 }, (_, i) => {
      const y = [0.15, 0.6, -0.12][i % 3]
      const a = i * 2.4 + 0.5
      const dir = new Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y))
      const b = new Group()
      const stem = mesh(new CylinderGeometry(2.4, 2.4, 14, 10), BLUE, 0, 15, 0)
      b.add(stem)
      for (const k of [-1, 1]) {
        const f = mesh(new CylinderGeometry(2.4, 2.4, 14, 10), BLUE, k * 5, 4, 0)
        f.rotation.z = k * 0.75
        const cap = mesh(new CylinderGeometry(2.8, 2.8, 5, 10), '#66b6e8', k * 9.4, -0.6, 0)
        cap.rotation.z = k * 0.75
        b.add(f, cap)
      }
      const drugs = [-1, 1].map((k) => mesh(new SphereGeometry(3.4, 12, 10), ORANGE, k * 4.6, 17, 0, 1.02))
      b.add(...drugs)
      b.quaternion.setFromUnitVectors(up, dir)
      g.add(b)
      return { b, dir, drugs }
    })
    animate((t) => {
      const u = (t / 11) % 1
      let hurt = 0
      antibodies.forEach(({ b, dir, drugs }, i) => {
        const v = Math.min(1, Math.max(0, (u - i * 0.035) / 0.3))
        const e = 1 - (1 - v) ** 3
        const give = Math.min(1, Math.max(0, (u - 0.36 - i * 0.03) / 0.14))
        hurt += give / 9
        const shrink = u > 0.94 ? (1 - u) / 0.06 : Math.min(1, v * 6)
        b.position.copy(cell.position).addScaledVector(dir, 41 + (1 - e) * 52)
        b.scale.setScalar(Math.max(0.001, shrink))
        drugs.forEach((d, k) => {
          d.position.set((k ? 1 : -1) * 4.6 * (1 - give), 17 - give * 34, 0)
          d.visible = give < 1
        })
      })
      const grow = u > 0.94 ? (u - 0.94) / 0.06 : 0
      cell.scale.setScalar(1 - hurt * 0.5 + grow * 0.5 * hurt + Math.sin(t * 2) * 0.012)
      cell.rotation.y = t * 0.06
    })
  },

  planqc: (g, animate) => {
    hall(g, 180, 42, 44, '#dfe3f5')
    // Beams of light cross and form an egg carton. One atom sits in every hollow.
    g.add(box(150, 12, 132, '#2a3947', 0, 0, 30))
    const N = 6
    const S = 17
    const n = 48
    const size = N * S
    const pos: number[] = []
    const idx: number[] = []
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const x = (i / n - 0.5) * size
        const z = (j / n - 0.5) * size
        pos.push(x, 38 - 9 * Math.sin((x / S) * Math.PI) ** 2 * Math.sin((z / S) * Math.PI) ** 2, z)
        if (i < n && j < n) {
          const p = i * (n + 1) + j
          idx.push(p, p + 1, p + n + 1, p + n + 1, p + 1, p + n + 2)
        }
      }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const light = new Mesh(geo, mat('#7b6fe0', 1.01, DoubleSide))
    light.position.z = 30
    g.add(light)
    for (const [x, z, turn] of [[-66, 30, 0], [66, 30, Math.PI], [0, -30, -Math.PI / 2], [0, 90, Math.PI / 2]]) {
      const l = new Group()
      l.add(box(16, 18, 26, '#ffffff', -4, 0, 0), box(16.4, 4, 26.4, '#7b6fe0', -4, 9, 0), mesh(new CylinderGeometry(5, 6, 7, 18).rotateZ(-Math.PI / 2), DARK, 7, 12, 0))
      g.add(at(l, x, 12, z, turn))
    }
    const atoms: Mesh[] = []
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const a = mesh(new SphereGeometry(4.6, 14, 12), '#ffffff', (i - (N - 1) / 2) * S, 38, 30 + (j - (N - 1) / 2) * S, 1.02)
        atoms.push(a)
        g.add(a)
      }
    const paints = ['#ff5fa8', '#ffd23f', '#5fe3ff', '#ffffff'].map((c) => mat(c, 1.02))
    const pair = [0, 1, 2].map(() => {
      const m = mesh(new CylinderGeometry(1.3, 1.3, S, 8), '#ff5fa8', 0, 0, 0, 1.02)
      g.add(m)
      return m
    })
    const read = mesh(new CylinderGeometry(1.2, 1.2, 66, 8), '#ff5fa8', 0, 0, 0, 1.02)
    g.add(read, box(26, 12, 26, '#ffffff', 0, 108, 30), box(5, 118, 5, '#5d6f86', -34, 0, -26), box(5, 5, 60, '#5d6f86', -34, 114, 4), box(40, 5, 5, '#5d6f86', -16, 114, 32))
    animate((t) => {
      const beat = Math.floor(t * 1.4)
      atoms.forEach((a, k) => {
        const h = (Math.imul(k + 7, 2654435761) ^ Math.imul(beat, 40503)) >>> 0
        a.material = h % 5 ? paints[3] : paints[(h >>> 4) % 3]
        a.position.y = 38 + Math.sin(t * 3 + k * 1.3) * 0.9
      })
      // A gate joins two neighbors for a moment.
      pair.forEach((m, k) => {
        const h = (Math.imul(beat * 3 + k + 1, 2654435761) >>> 0) / 4294967296
        const i = Math.floor(h * (N - 1))
        const j = Math.floor(((h * 97) % 1) * N)
        const across = (beat + k) % 2 === 0
        const [p, q] = across ? [i * N + j, (i + 1) * N + j] : [Math.min(j, N - 1) * N + i, Math.min(j, N - 1) * N + i + 1]
        m.position.copy(atoms[p].position).add(atoms[q].position).multiplyScalar(0.5)
        m.rotation.set(across ? 0 : Math.PI / 2, 0, across ? Math.PI / 2 : 0)
        atoms[p].material = atoms[q].material = paints[0]
      })
      const target = atoms[(beat * 11) % atoms.length].position
      read.position.set(target.x / 2, 75, 30 + (target.z - 30) / 2)
      read.scale.y = Math.hypot(target.x, 68, target.z - 30) / 66
      read.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(-target.x, 68, 30 - target.z).normalize())
      read.visible = (t * 1.4) % 1 < 0.55
    })
  },

  'marvel-fusion': (g, animate) => {
    hall(g, 196, 44, 46, '#e4def2')
    // Many lasers hit one tiny target at the same instant.
    const mid = new Vector3(0, 52, 34)
    g.add(tube(46, 50, 8, '#5d6f86', 0, 0, 34), tube(8, 16, 20, DARK, 0, 6, 34))
    for (const [r, x, y] of [[33, 0, 0], [33, Math.PI / 2, 0], [33, 0, Math.PI / 2], [33, 0, Math.PI / 4], [33, 0, -Math.PI / 4]]) {
      const ring = mesh(new TorusGeometry(r, 2.2, 8, 48), '#aab8c4', mid.x, mid.y, mid.z)
      ring.rotation.set(x, y, 0)
      g.add(ring)
    }
    const up = new Vector3(0, 1, 0)
    const beams: Mesh[] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.31
      const high = i % 2 ? 78 : 26
      const from = new Vector3(Math.cos(a) * 84, high, 34 + Math.sin(a) * 56)
      const gun = new Group()
      gun.add(mesh(new CylinderGeometry(6, 6, 27, 16), '#ffffff'), mesh(new CylinderGeometry(6.4, 6.4, 5, 16), PINK, 0, 6, 0), mesh(new CylinderGeometry(4, 5.4, 5, 16), DARK, 0, 15, 0))
      const dir = mid.clone().sub(from)
      gun.position.copy(from)
      gun.quaternion.setFromUnitVectors(up, dir.clone().normalize())
      g.add(gun, box(4, high - 4, 4, '#5d6f86', from.x, 0, from.z))
      const beam = mesh(new CylinderGeometry(1.5, 2.6, dir.length() - 17, 8), '#ff3fa0', 0, 0, 0, 1.02)
      beam.position.copy(from).addScaledVector(dir.normalize(), (beam.geometry as CylinderGeometry).parameters.height / 2 + 17)
      beam.quaternion.copy(gun.quaternion)
      beam.castShadow = false
      beams.push(beam)
      g.add(beam)
    }
    const pellet = mesh(new SphereGeometry(3.4, 14, 12), GOLD, 0, 0, 34, 1.02)
    const flash = mesh(new SphereGeometry(10, 20, 16), '#fff3b0', mid.x, mid.y, mid.z, 1.02)
    const wave = mesh(new TorusGeometry(14, 1.6, 8, 44).rotateX(Math.PI / 2), YELLOW, mid.x, mid.y, mid.z, 1.02)
    const sparks = Array.from({ length: 12 }, () => mesh(new SphereGeometry(1.8, 8, 6), YELLOW, 0, 0, 0, 1.02))
    g.add(pellet, flash, wave, ...sparks, tube(5, 5, 22, '#ffffff', 0, 96, 34), box(4, 116, 4, '#5d6f86', 0, 0, -12), box(4, 4, 48, '#5d6f86', 0, 116, 12))
    animate((t) => {
      const u = (t % 3) / 3
      const fall = Math.min(1, u / 0.45)
      pellet.visible = u < 0.52
      pellet.position.y = 96 - 44 * fall * fall
      const shot = u > 0.45 && u < 0.56
      beams.forEach((b) => (b.visible = shot))
      const v = Math.min(1, Math.max(0, (u - 0.5) / 0.32))
      flash.visible = v > 0 && v < 1
      flash.scale.setScalar(0.3 + Math.sin(Math.min(1, v * 1.6) * Math.PI) * 1.7)
      wave.visible = flash.visible
      wave.scale.setScalar(0.4 + v * 1.9)
      sparks.forEach((s, i) => {
        const y = 1 - (i + 0.5) / 6
        const r = Math.sqrt(1 - y * y)
        s.visible = flash.visible
        s.position.set(mid.x + Math.cos(i * 2.4) * r * v * 58, mid.y + y * v * 46, mid.z + Math.sin(i * 2.4) * r * v * 58)
        s.scale.setScalar(1.2 - v)
      })
    })
  },

  phlair: (g, animate) => {
    // Fans pull in air. CO2 stays behind and goes into the ground.
    g.add(box(200, 3, 200, '#8fc07a'), box(178, 3, 66, '#d6dde2', 0, 2, -30))
    g.add(box(150, 70, 30, '#ffffff', -8, 5, -44), box(154, 5, 34, GREEN, -8, 74, -44))
    const fans = [0, 1, 2, 3, 4, 5].map((i) => {
      const x = -56 + (i % 3) * 48
      const y = i < 3 ? 57 : 24
      g.add(mesh(new CylinderGeometry(15.5, 15.5, 3, 32).rotateX(Math.PI / 2), DARK, x, y, -28.5), mesh(new TorusGeometry(15.5, 1.8, 8, 36), '#c9d5dc', x, y, -27))
      const f = new Group()
      f.position.set(x, y, -26)
      for (let k = 0; k < 5; k++) {
        const b = mesh(new BoxGeometry(5.4, 13, 1), '#cfe9f7', 0, 7.5, 0)
        b.rotation.y = 0.5
        const p = new Group()
        p.rotation.z = (k / 5) * Math.PI * 2
        p.add(b)
        f.add(p)
      }
      f.add(ball(3, BLUE, 0, 0, 1))
      g.add(f)
      return f
    })
    const air = Array.from({ length: 26 }, (_, i) => (i % 3 ? ball(2.2, '#ffffff') : ball(3.2, DARK)))
    g.add(...air)
    // Solar panels in front, the well at the side.
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 4; i++) {
        const p = box(29, 1.6, 20, BLUE, -74 + i * 34, 12, 40 + r * 34)
        p.rotation.x = 0.5
        const line = box(29.4, 1.8, 1, '#cfe6f5', -74 + i * 34, 12, 40 + r * 34)
        line.rotation.x = 0.5
        g.add(p, line, box(2, 11, 2, DARK, -74 + i * 34, 2, 40 + r * 34))
      }
    const pipe = new Path((t, v) => (t < 0.45 ? v.set(66 + t * 42, 14, -44 + t * 4) : v.set(85, 14, -42 + ((t - 0.45) / 0.55) * 66)))
    g.add(mesh(new TubeGeometry(pipe, 44, 4, 12), ORANGE), tube(12, 14, 8, DARK, 85, 2, 28), tube(5, 5, 26, ORANGE, 85, 4, 28), mesh(new TorusGeometry(8, 1.6, 8, 24).rotateX(Math.PI / 2), YELLOW, 85, 32, 28))
    const lumps = Array.from({ length: 6 }, () => ball(4.8, DARK))
    g.add(...lumps)
    animate((t) => {
      fans.forEach((f, i) => (f.rotation.z = -t * (2.6 + (i % 2) * 0.5)))
      air.forEach((a, i) => {
        const dark = i % 3 === 0
        const u = (t * 0.17 + i * 0.618) % 1
        const k = i % 6
        const x = -56 + (k % 3) * 48
        const y = k < 3 ? 57 : 24
        const spread = (1 - u) * (1 - u)
        // Clean air passes over the top, CO2 ends at the filter.
        a.position.set(x + Math.sin(i * 2.4) * 26 * spread, y + Math.cos(i * 1.7) * 13 * spread + 4 * spread, -26 + (1 - u) * 104)
        a.scale.setScalar(Math.min(1, u * 5, (1 - u) * 7) * (dark ? 1.1 : 1) + 0.001)
      })
      lumps.forEach((l, i) => {
        const u = (t * 0.12 + i / 6) % 1
        if (u < 0.8) pipe.getPoint(u / 0.8, l.position)
        l.position.y = u < 0.8 ? 21 : 34 - ((u - 0.8) / 0.2) * 40
        if (u >= 0.8) l.position.set(85, l.position.y, 28)
      })
    })
  },

  'ithera-medical': (g, animate) => {
    hall(g, 190, 42, 44, '#dceff0')
    // Light goes into the arm, sound comes back out and draws the picture.
    g.add(box(120, 5, 46, '#ffffff', -6, 26, 40), box(110, 26, 36, '#9fb4c0', -6, 0, 40))
    const skin = '#f0c7a4'
    const limb = mesh(new CylinderGeometry(10, 13, 92, 24).rotateZ(Math.PI / 2), skin, -12, 43, 40)
    g.add(limb, ball(13, skin, 38, 43, 40), box(26, 28, 32, BLUE, -58, 30, 40))
    for (let i = 0; i < 4; i++) g.add(mesh(new CylinderGeometry(3, 3, 20, 12).rotateZ(Math.PI / 2), skin, 54, 43, 31 + i * 6))
    const probe = new Group()
    probe.add(box(13, 12, 24, DARK, 0, 0, 0), box(12, 26, 18, '#ffffff', 0, 12, 0), tube(4, 4, 10, DARK, 0, 38, 0))
    g.add(probe)
    const flash = mesh(new CylinderGeometry(5, 9, 14, 16), ORANGE, 0, -7, 0, 1.02)
    probe.add(flash)
    const waves = [0, 1, 2].map(() => {
      const w = mesh(new TorusGeometry(10, 1.1, 8, 36), '#4fd0e0', 0, 0, 0, 1.02)
      g.add(w)
      return w
    })
    // The screen shows the vessels that the sound found.
    g.add(box(6, 44, 6, DARK, 40, 0, -14), box(104, 66, 5, DARK, 34, 40, -16))
    const vessels = [[ORANGE, 0], ['#ff5a5a', 2.1], ['#4fd0e0', 4.2]].map(([c, p], k) => {
      const path = new Path((u, v) => v.set(-14 + u * 96, 56 + k * 15 + Math.sin(u * 7 + (p as number)) * 6, -12.6))
      const m = mesh(new TubeGeometry(path, 40, 2.1 - k * 0.3, 8), c as string, 0, 0, 0, 1.02)
      g.add(m)
      return m
    })
    const total = vessels.map((m) => m.geometry.index!.count)
    animate((t) => {
      const u = (Math.sin(t * 0.5) + 1) / 2
      const x = -36 + u * 62
      probe.position.set(x, 55, 40)
      const beat = (t * 1.6) % 1
      flash.visible = beat < 0.22
      waves.forEach((w, i) => {
        const v = Math.min(1, Math.max(0, beat * 1.3 - 0.15 - i * 0.14))
        w.visible = v > 0 && v < 1
        w.position.set(x, 43 + v * 16, 40)
        w.scale.setScalar(0.5 + v * 2)
      })
      vessels.forEach((m, k) => m.geometry.setDrawRange(0, Math.floor((total[k] * (0.15 + 0.85 * u)) / 3) * 3))
    })
  },

  'erc-system': (g, animate) => {
    // It rises on eight propellers, then a ninth would push it forward.
    hall(g, 150, 40, 40, '#d7e2ee')
    g.add(tube(66, 68, 4, '#8b98a5', 8, 0, 34), tube(57, 57, 0.8, '#ffffff', 8, 4, 34), tube(54, 54, 1, '#8b98a5', 8, 4, 34))
    g.add(box(8, 1.2, 40, '#ffffff', -4, 4.6, 34), box(8, 1.2, 40, '#ffffff', 20, 4.6, 34), box(18, 1.2, 8, '#ffffff', 8, 4.6, 34))
    const craft = new Group()
    const body = mesh(new SphereGeometry(13, 24, 16), '#ffffff', 0, 16, 0)
    body.scale.set(1, 0.95, 2.5)
    const glass = mesh(new SphereGeometry(10.5, 20, 14), DARK, 0, 19, 16)
    glass.scale.set(1.05, 0.85, 1.4)
    craft.add(body, glass, box(128, 3, 15, '#ffffff', 0, 27, 0), box(12, 3.2, 15.4, ORANGE, -58, 27, 0), box(12, 3.2, 15.4, ORANGE, 58, 27, 0))
    craft.add(box(27, 4, 9, '#d8333f', 0, 14, -4), box(9, 4, 27.5, '#d8333f', 0, 14, -4))
    const props: Group[] = []
    for (const k of [-1, 1]) {
      for (const x of [27, 50]) {
        craft.add(box(4.5, 4.5, 74, '#c9d5dc', k * x, 26, 0))
        for (const z of [-34, 34]) {
          const p = new Group()
          p.position.set(k * x, 34, z)
          p.add(tube(1.6, 1.6, 5, DARK, 0, -5, 0), box(20, 1, 2.4, DARK), box(2.4, 1, 20, DARK))
          craft.add(p)
          props.push(p)
        }
      }
      craft.add(box(3, 4, 40, DARK, k * 9, 0, 0), box(2, 7, 2, DARK, k * 9, 3, 10), box(2, 7, 2, DARK, k * 9, 3, -10))
    }
    craft.add(box(4, 5, 34, '#ffffff', 0, 18, -44), box(3, 20, 11, ORANGE, 0, 20, -56), box(38, 2.4, 10, '#ffffff', 0, 39, -57))
    g.add(craft)
    const dust = Array.from({ length: 14 }, () => ball(3, '#ffffff'))
    g.add(...dust)
    // A paramedic with a stretcher waits at the edge.
    g.add(box(34, 3, 12, '#ffffff', -76, 13, 76), box(9, 4, 9, YELLOW, -88, 16, 76), box(2, 13, 2, DARK, -90, 0, 76), box(2, 13, 2, DARK, -62, 0, 76))
    g.add(box(9, 15, 7, DARK, -52, 0, 82), box(12, 17, 8, ORANGE, -52, 15, 82), ball(5.5, '#f0c7a4', -52, 37, 82))
    animate((t) => {
      const u = (t / 14) % 1
      const s = Math.min(1, Math.max(0, u < 0.5 ? (u - 0.1) / 0.25 : (0.92 - u) / 0.25))
      const h = s * s * (3 - 2 * s)
      craft.position.set(8 + Math.sin(t * 0.7) * 3 * h, 5 + h * 62, 34)
      craft.rotation.set(Math.sin(t * 0.9) * 0.04 * h, -0.55 + Math.sin(t * 0.35) * 0.2 * h, Math.sin(t * 1.1) * 0.04 * h)
      const spin = u > 0.04 && u < 0.97
      props.forEach((p, i) => (p.rotation.y = spin ? t * (i % 2 ? 17 : -17) : 0.4))
      dust.forEach((d, i) => {
        const v = (t * 0.7 + i / 14) % 1
        const a = i * 2.4
        d.position.set(8 + Math.cos(a) * (24 + v * 46), 7 + v * 5, 34 + Math.sin(a) * (24 + v * 46))
        d.scale.setScalar(spin && h < 0.55 ? Math.sin(v * Math.PI) * (1 - h) + 0.001 : 0.001)
      })
    })
  },

  adjucor: (g, animate) => {
    hall(g, 180, 42, 44, '#f3dfe2')
    // Three air cushions hug the heart and squeeze in its rhythm. They never touch the blood.
    const heart = new Group()
    heart.position.set(-6, 66, 34)
    heart.rotation.z = -0.35
    const main = ball(27, '#c8323f')
    main.scale.set(1, 1.3, 0.95)
    const tipOf = mesh(new ConeGeometry(23.6, 36, 28).rotateX(Math.PI), '#c8323f', 0, -27, 0)
    const top = ball(15, '#a92634', -13, 26, 2)
    const top2 = ball(14, '#a92634', 12, 27, -3)
    heart.add(main, tipOf, top, top2)
    const arch = new Path((t, v) => v.set(-4 + Math.sin(t * Math.PI) * 5 + t * 26, 30 + Math.sin(t * Math.PI) * 27, 2 - t * 10))
    heart.add(mesh(new TubeGeometry(arch, 24, 6.4, 14), '#e5505c'), tube(5.4, 5.4, 26, '#3f6fb5', -18, 32, -2))
    const cushions = [0, 1, 2].map((i) => {
      const c = new Group()
      c.rotation.y = i * ((Math.PI * 2) / 3) - 0.7
      const pad = ball(15, '#8fdcea', 0, -4, 25)
      pad.scale.set(1.3, 1.5, 0.42)
      c.add(pad)
      heart.add(c)
      return pad
    })
    for (const [y, r] of [[-24, 22.5], [14, 27.5]]) heart.add(mesh(new TorusGeometry(r, 1.6, 8, 40).rotateX(Math.PI / 2), '#ffffff', 0, y, 0))
    g.add(heart, tube(30, 34, 6, DARK, -6, 0, 34), tube(3, 3, 20, '#5d6f86', -6, 4, 34))
    // The drive unit with its air hose, and the heartbeat on a screen.
    g.add(box(34, 34, 24, '#ffffff', 66, 0, 48), box(35, 6, 25, PINK, 66, 34, 48), box(22, 12, 1, DARK, 66, 16, 60.5))
    const hose = new Path((t, v) => v.set(66 - t * 55, 40 + Math.sin(t * Math.PI) * 16 + t * 2, 48 - t * 4))
    g.add(mesh(new TubeGeometry(hose, 30, 2.4, 10), '#8fdcea'))
    g.add(box(82, 40, 4, DARK, 44, 58, -34), box(4, 58, 4, DARK, 44, 0, -34))
    const dots = Array.from({ length: 34 }, () => mesh(new SphereGeometry(1.7, 8, 6), '#7dffb0', 0, 0, -31, 1.02))
    g.add(...dots)
    const pulse = (u: number) => {
      const v = ((u % 1) + 1) % 1
      return v < 0.12 ? Math.sin((v / 0.12) * Math.PI) : v < 0.2 ? -0.3 * Math.sin(((v - 0.12) / 0.08) * Math.PI) : v > 0.38 && v < 0.56 ? 0.25 * Math.sin(((v - 0.38) / 0.18) * Math.PI) : 0
    }
    animate((t) => {
      const v = (t * 1.05) % 1
      const squeeze = v < 0.45 ? Math.sin((v / 0.45) * Math.PI) : 0
      main.scale.set(1 - squeeze * 0.12, 1.3 - squeeze * 0.05, 0.95 - squeeze * 0.12)
      tipOf.scale.set(1 - squeeze * 0.12, 1, 1 - squeeze * 0.12)
      top.scale.setScalar(1 + squeeze * 0.1)
      top2.scale.setScalar(1 + squeeze * 0.1)
      cushions.forEach((p) => {
        p.scale.set(1.3, 1.5, 0.42 + squeeze * 0.3)
        p.position.z = 25 - squeeze * 1.5
      })
      heart.rotation.y = Math.sin(t * 0.3) * 0.35
      dots.forEach((d, i) => d.position.set(8 + i * 2.2, 72 + pulse(t * 1.05 - (33 - i) / 20) * 17, -31))
    })
  },

  cargokite: (g, animate) => {
    // The hull lifts out of the water on foils, the kite pulls from high above.
    g.add(box(206, 5, 206, '#2f7fb8', 0, -2, 0))
    const crests = Array.from({ length: 26 }, (_, i) => {
      const w = box(14 + (i % 3) * 6, 1.6, 3, '#bfe3f5')
      g.add(w)
      return w
    })
    const ship = new Group()
    for (const k of [-1, 1]) {
      const hull = box(9, 11, 84, '#ffffff', k * 21, 0, 0)
      const bow = mesh(new ConeGeometry(6.4, 20, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2), '#ffffff', k * 21, 5.5, 51)
      ship.add(hull, bow, box(9.4, 3, 84.4, ORANGE, k * 21, 8, 0), box(2.4, 15, 7, DARK, k * 21, -15, 24), box(2.4, 15, 7, DARK, k * 21, -15, -30))
    }
    ship.add(box(58, 2, 8, DARK, 0, -15, 24), box(58, 2, 8, DARK, 0, -15, -30), box(50, 4, 78, '#dfe6ea', 0, 11, 0))
    const paints = [BLUE, ORANGE, GREEN, YELLOW, PINK, '#c5533a']
    for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) for (let l = 0; l < 2; l++) ship.add(box(18.5, 11, 14, paints[(r * 3 + k * 2 + l) % 6], -9.7 + k * 19.4, 15 + l * 11.3, -29 + r * 15))
    ship.add(tube(5, 7, 9, DARK, 0, 15, 34))
    g.add(ship)
    const kite = new Group()
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.27
      const p = box(12, 2.4, 20, i % 2 ? '#ffffff' : ORANGE, Math.sin(a) * 40, Math.cos(a) * 40 - 40, 0)
      p.rotation.z = -a
      kite.add(p)
    }
    g.add(kite)
    const lines = [0, 1, 2].map(() => {
      const l = mesh(new CylinderGeometry(0.7, 0.7, 1, 6), '#ffffff')
      g.add(l)
      return l
    })
    const up = new Vector3(0, 1, 0)
    const from = new Vector3()
    const to = new Vector3()
    const side = new Vector3()
    const link = (m: Mesh, a: Vector3, b: Vector3) => {
      side.copy(b).sub(a)
      m.scale.y = side.length()
      m.position.copy(a).addScaledVector(side, 0.5)
      m.quaternion.setFromUnitVectors(up, side.normalize())
    }
    animate((t) => {
      const lift = 17 + Math.sin(t * 0.8) * 1.6
      ship.position.set(-8, lift, 4)
      ship.rotation.set(Math.sin(t * 0.8 + 1) * 0.02, 0.35, Math.sin(t * 0.6) * 0.03)
      // The kite flies figures of eight.
      kite.position.set(30 + Math.sin(t * 0.9) * 32, 116 + Math.sin(t * 1.8) * 9, 62)
      kite.rotation.set(0.45, 0.35, -Math.cos(t * 0.9) * 0.4)
      kite.updateMatrixWorld()
      from.set(4, lift + 24, 36)
      const knot = lines[0].position.clone().copy(kite.position)
      knot.y -= 30
      link(lines[0], from, knot)
      for (const k of [-1, 1]) {
        to.set(k * 30, -13, 0).applyEuler(kite.rotation).add(kite.position)
        link(lines[k < 0 ? 1 : 2], knot, to)
      }
      crests.forEach((w, i) => {
        const v = (t * 0.11 + i * 0.618) % 1
        w.position.set(((i * 47) % 180) - 90, 3, 98 - v * 196)
        w.scale.setScalar(Math.sin(v * Math.PI) + 0.01)
      })
    })
  },

  telura: (g, animate) => {
    // A cut through the ground. The bit sends lightning through the rock and the rock bursts from inside.
    g.add(box(84, 1.5, 60, '#d6dde2', -40, 0, -56))
    const layers: [string, number][] = [['#8a4b3c', 34], ['#a8694c', 22], ['#c79a68', 16], ['#8fc07a', 5]]
    let y = 0
    for (const [c, h] of layers) {
      g.add(box(150, h, 34, c, 0, y, -20), box(48, h, 46, c, 51, y, 20))
      y += h
    }
    for (let i = 0; i < 16; i++) g.add(ball(2.6 + (i % 3), '#6d392d', -70 + ((i * 53) % 142), 5 + ((i * 17) % 24), -70 + ((i * 53) % 142) > 29 ? 42 : -3.5))
    // The rig on top.
    for (const [x, z] of [[-15, 2], [15, 2], [-15, -26], [15, -26]]) {
      const l = mesh(new CylinderGeometry(1.8, 1.8, 74, 8), BLUE, x * 0.62, y + 36, -12 + (z + 12) * 0.62)
      l.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(-x * 0.76, 72, -(z + 12) * 0.76).normalize())
      g.add(l)
    }
    g.add(box(16, 5, 16, YELLOW, 0, y + 70, -12), box(26, 16, 18, '#ffffff', 50, y, -10), box(27, 4, 19, ORANGE, 50, y + 16, -10), box(20, 12, 14, '#ffffff', -50, y, -10))
    const string = new Group()
    string.add(mesh(new CylinderGeometry(3.4, 3.4, 116, 14), '#aab8c4', 0, 58, 0), mesh(new CylinderGeometry(11, 11, 20, 24), LIGHT, 0, 6, 0), mesh(new CylinderGeometry(11.4, 11.4, 4, 24), ORANGE, 0, 12, 0))
    for (let i = 0; i < 6; i++) string.add(tube(1.8, 1.2, 8, DARK, Math.cos(i * 1.047) * 8, -11, Math.sin(i * 1.047) * 8))
    g.add(string)
    g.add(box(102, 6, 46, '#6d392d', -24, 0, 20))
    const bolts = Array.from({ length: 5 }, () => {
      const b = new Group()
      for (let k = 0; k < 4; k++) {
        const s = mesh(new CylinderGeometry(1.2, 1.2, 9, 6), '#fff27a', 0, 0, 0, 1.02)
        s.castShadow = false
        b.add(s)
      }
      g.add(b)
      return b
    })
    const glow = mesh(new CylinderGeometry(20, 20, 0.6, 28), '#7fe3ff', 0, 6.4, 12, 1.02)
    const chips = Array.from({ length: 14 }, (_, i) => box(4 + (i % 3), 4, 4, i % 2 ? '#8a4b3c' : '#a8694c'))
    g.add(glow, ...chips)
    const rand = (n: number) => (Math.imul(n + 11, 2654435761) >>> 0) / 4294967296
    animate((t) => {
      const beat = Math.floor(t * 2)
      const u = (t * 2) % 1
      const h = 20 + Math.sin(t * 0.5) * 3
      string.position.set(0, h + 8, 12)
      const on = u < 0.5
      glow.visible = on
      glow.scale.set(0.5 + u, 1, 0.5 + u)
      bolts.forEach((b, i) => {
        b.visible = on
        let x = Math.cos(i * 1.257) * 11
        let yy = h - 8
        b.children.forEach((s, k) => {
          const dx = (rand(beat * 31 + i * 7 + k) - 0.5) * 14
          s.position.set(x + dx / 2, yy - 2.2, 12 + Math.sin(i * 1.257) * 11 + k)
          s.rotation.z = Math.atan2(dx, 4.4)
          x += dx
          yy -= 4.4
        })
      })
      chips.forEach((c, i) => {
        const v = (t * 0.55 + i / 14) % 1
        const a = i * 2.4
        const r = 14 + Math.sin(i) * 3
        // Mud carries the pieces up along the pipe.
        c.position.set(Math.cos(a) * r, 8 + v * (y - 4), 12 + Math.sin(a) * r * 0.7)
        c.rotation.set(t * 2 + i, t + i, 0)
        c.scale.setScalar(Math.min(1, v * 8, (1 - v) * 6) + 0.001)
      })
    })
  },

  ebenbuild: (g, animate) => {
    hall(g, 184, 42, 44, '#e6eef8')
    // On the left the lungs of a patient, on the right their copy in the computer.
    const lung = (k: number, r: number, h: number, f: (v: Vector3) => void) => {
      const n = 120
      for (let i = 0; i < n; i++) {
        const y = 1 - ((i + 0.5) / n) * 2
        const q = Math.sqrt(1 - y * y)
        const a = i * 2.39996
        const v = new Vector3(Math.cos(a) * q, y, Math.sin(a) * q)
        const wide = 1 - 0.32 * y
        v.set(v.x * r * wide, v.y * h, v.z * r * 0.85 * wide)
        // The inner side is flat, where the heart sits.
        if (v.x * k < -r * 0.45) v.x = -k * r * 0.45
        v.x += k * (r + 5)
        f(v)
      }
    }
    const real = new Group()
    const twin = new Group()
    for (const k of [-1, 1]) {
      const l = ball(1, '#ef8f9d', k * 21, 0, 0)
      l.scale.set(16, 31, 15)
      const low = ball(1, '#e37b8b', k * 23, -13, 0)
      low.scale.set(18, 20, 16)
      real.add(l, low)
      lung(k, 16, 32, (v) => twin.add(mesh(new SphereGeometry(1.5, 6, 5), '#3fb8f0', v.x, v.y, v.z, 1.02)))
    }
    const windpipe = (o: Group, c: string, glow: number) => {
      o.add(mesh(new CylinderGeometry(4.6, 4.6, 26, 16), c, 0, 37, 0, glow))
      for (const k of [-1, 1]) {
        const p = new Path((t, v) => v.set(k * t * 17, 25 - t * 14 - Math.sin(t * 3) * 1.5, t * 3))
        o.add(mesh(new TubeGeometry(p, 12, 3.4, 10), c, 0, 0, 0, glow))
      }
    }
    windpipe(real, '#f7d6cf', 0.5)
    windpipe(twin, '#8fdcff', 1.02)
    real.position.set(-48, 58, 40)
    twin.position.set(52, 62, 14)
    real.rotation.y = twin.rotation.y = -0.45
    g.add(real, twin, tube(34, 38, 6, DARK, -48, 0, 40), tube(3, 3, 26, '#5d6f86', -48, 4, 40), tube(38, 42, 8, DARK, 52, 0, 14), mesh(new TorusGeometry(33, 1.6, 8, 48).rotateX(Math.PI / 2), '#3fb8f0', 52, 9, 14, 1.02))
    const scan = mesh(new TorusGeometry(45, 1.5, 8, 56).rotateX(Math.PI / 2), YELLOW, -48, 60, 40, 1.02)
    g.add(scan)
    const path = new Path((t, v) => v.set(-10 + t * 34, 66 + Math.sin(t * Math.PI) * 18, 36 - t * 18))
    const bits = Array.from({ length: 6 }, () => box(3.4, 3.4, 3.4, '#3fb8f0'))
    bits.forEach((b) => (b.material = mat('#3fb8f0', 1.02)))
    const air = Array.from({ length: 6 }, () => ball(2.3, '#ffffff'))
    g.add(...bits)
    real.add(...air)
    animate((t) => {
      const breath = (Math.sin(t * 1.3) + 1) / 2
      const late = (Math.sin(t * 1.3 - 0.35) + 1) / 2
      real.scale.set(0.95 + breath * 0.12, 0.98 + breath * 0.05, 0.95 + breath * 0.14)
      twin.scale.set(0.95 + late * 0.12, 0.98 + late * 0.05, 0.95 + late * 0.14)
      scan.position.y = 62 + Math.sin(t * 0.8) * 32
      bits.forEach((b, i) => {
        const u = (t * 0.4 + i / 6) % 1
        path.getPoint(u, b.position)
        b.rotation.set(t * 2, t * 2 + i, 0)
        b.scale.setScalar(Math.sin(u * Math.PI) + 0.01)
      })
      const inhale = Math.cos(t * 1.3) > 0
      air.forEach((a, i) => {
        const u = (t * 0.8 + i / 6) % 1
        a.position.set(Math.sin(i * 2.4) * 5 * u, inhale ? 74 - u * 24 : 50 + u * 24, 0)
        a.scale.setScalar(Math.sin(u * Math.PI) + 0.01)
      })
    })
  },

  ceregate: (g, animate) => {
    // A signal runs through an implant to the brain. The feet come unstuck and the person walks.
    hall(g, 184, 42, 44, '#e3eef5')
    const brain = new Group()
    brain.position.set(-48, 74, 26)
    for (const k of [-1, 1]) {
      const half = ball(1, '#e58f9d', k * 9.5, 0, 0)
      half.scale.set(12, 18, 25)
      brain.add(half)
      // Rows of soft bumps stand for the folds.
      for (let i = 0; i < 34; i++) {
        const y = 1 - (i + 0.5) / 17
        const r = Math.sqrt(1 - y * y)
        const v = i * 2.39996
        const x = Math.cos(v) * r
        if (x * k < -0.25) continue
        const fold = ball(1, i % 3 ? '#f4b3bf' : '#eea2b0', k * 9.5 + x * 11, y * 17, Math.sin(v) * r * 24)
        fold.scale.set(5, 4.2, 7)
        fold.rotation.y = i
        brain.add(fold)
      }
    }
    brain.add(ball(9, '#e58f9d', 0, -15, -15), tube(5, 4, 20, '#f6bcc5', 0, -32, -8))
    g.add(brain, tube(26, 30, 6, DARK, -48, 0, 26), tube(2.6, 2.6, 42, '#5d6f86', -48, 4, 18))
    // The implant sits under the collarbone and is about the size of a matchbox.
    g.add(mesh(new CylinderGeometry(12, 12, 6, 28).rotateX(Math.PI / 2), '#c9d5dc', -86, 34, 62), mesh(new CylinderGeometry(7, 7, 6.6, 28).rotateX(Math.PI / 2), BLUE, -86, 34, 62), tube(2.4, 2.4, 24, '#5d6f86', -86, 0, 62))
    const lead = new Path((t, v) => v.set(-86 + t * 44, 44 + Math.sin(t * Math.PI * 0.62) * 66 * (1 - t * 0.22), 62 - t * 34))
    g.add(mesh(new TubeGeometry(lead, 44, 1.5, 8), '#5d6f86'))
    const sparks = Array.from({ length: 7 }, () => mesh(new SphereGeometry(3, 10, 8), YELLOW, 0, 0, 0, 1.02))
    g.add(...sparks)
    const glow = mesh(new SphereGeometry(6, 14, 10), YELLOW, -42, 94, 28, 1.02)
    g.add(glow)
    // The walker.
    g.add(box(104, 2, 44, '#cfd9df', 44, 0, 52))
    const steps = Array.from({ length: 6 }, (_, i) => box(8, 0.8, 30, '#ffffff', -2 + i * 18, 2, 52))
    g.add(...steps)
    const man = new Group()
    man.add(box(13, 22, 17, GREEN, 0, 27, 0), ball(8, '#f0c7a4', 0, 58, 0), ball(8.4, '#e4e8ec', -1.6, 60.5, 0))
    const legs = [-1, 1].map((k) => {
      const l = new Group()
      l.position.set(0, 28, k * 4.6)
      l.add(box(7, 26, 7, '#4c5f8a', 0, -26, 0), box(12, 4, 7.4, DARK, 2.5, -28, 0))
      man.add(l)
      return l
    })
    const arms = [-1, 1].map((k) => {
      const l = new Group()
      l.position.set(0, 47, k * 11)
      l.add(box(5.4, 21, 5.4, GREEN, 0, -20, 0), ball(3.4, '#f0c7a4', 0, -22, 0))
      man.add(l)
      return l
    })
    g.add(man)
    animate((t) => {
      const u = (t / 9) % 1
      const on = u > 0.22 && u < 0.95
      const x = u < 0.3 ? 0 : Math.min(1, (u - 0.3) / 0.62)
      const gone = u > 0.96 ? 0.001 : Math.min(1, u * 25 + 0.001)
      man.position.set(4 + x * 80, 3, 52)
      man.scale.setScalar(gone)
      const walking = u > 0.3 && u < 0.92
      const s = walking ? Math.sin(t * 6) * 0.55 : Math.sin(t * 22) * 0.05
      legs[0].rotation.z = s
      legs[1].rotation.z = -s
      arms[0].rotation.z = -s * 0.8
      arms[1].rotation.z = s * 0.8
      sparks.forEach((m, i) => {
        lead.getPoint((t * 0.55 + i / 7) % 1, m.position)
        m.visible = on
      })
      glow.visible = on
      glow.scale.setScalar(1 + Math.sin(t * 9) * 0.22)
      steps.forEach((o) => (o.material = mat(on && walking && Math.abs(man.position.x - o.position.x) < 10 ? YELLOW : '#ffffff', on ? 1.01 : 0.5)))
      brain.rotation.y = -0.4 + Math.sin(t * 0.4) * 0.2
    })
  },

  'peak-quantum': (g, animate) => {
    // Errors bounce off, because the protection is part of the chip.
    hall(g, 184, 42, 44, '#e3e0f5')
    g.add(box(136, 8, 118, '#2a3947', 0, 0, 30), box(116, 4, 100, GOLD, 0, 8, 30), box(104, 3, 88, '#3a3f78', 0, 12, 30))
    const xs = [-32, 0, 32]
    const zs = [2, 30, 58]
    for (const z of zs) g.add(box(66, 1.2, 2, '#9fd8f5', 0, 15, z))
    for (const x of xs) g.add(box(2, 1.2, 58, '#9fd8f5', x, 15, 30))
    const cells = xs.flatMap((x) => zs.map((z) => [x, z] as const))
    const cores = cells.map(([x, z]) => {
      g.add(tube(9, 9, 2.4, '#dfe6ea', x, 15, z), box(13, 1.4, 3, '#3a3f78', x, 17, z))
      const c = mesh(new SphereGeometry(4.6, 16, 12), '#5fe3ff', x, 23, z, 1.02)
      g.add(c)
      return c
    })
    const shields = cells.map(([x, z]) => {
      const s = new Group()
      s.position.set(x, 18, z)
      for (const [y, r] of [[2, 12.5], [9, 9.4]]) s.add(mesh(new TorusGeometry(r, 0.9, 8, 32).rotateX(Math.PI / 2), '#b9a5ff', 0, y, 0, 1.02))
      for (let i = 0; i < 4; i++) {
        const rib = mesh(new TorusGeometry(12.5, 0.9, 6, 20, Math.PI), '#b9a5ff', 0, 2, 0, 1.02)
        rib.rotation.y = (i * Math.PI) / 4
        s.add(rib)
      }
      g.add(s)
      return s
    })
    for (let i = 0; i < 10; i++) for (const k of [-1, 1]) g.add(box(3, 2, 10, GOLD, -45 + i * 10, 11, 30 + k * 54))
    const errors = Array.from({ length: 7 }, () => {
      const e = new Group()
      e.add(mesh(new SphereGeometry(3.2, 10, 8), '#ff5a5a', 0, 0, 0, 1.02))
      for (let i = 0; i < 6; i++) {
        const c = mesh(new ConeGeometry(1.4, 5, 6), '#ff5a5a', 0, 0, 0, 1.02)
        const d = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][i]
        c.position.set(d[0] * 4.4, d[1] * 4.4, d[2] * 4.4)
        c.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...(d as [number, number, number])))
        e.add(c)
      }
      g.add(e)
      return e
    })
    animate((t) => {
      const hit = shields.map(() => 0)
      errors.forEach((e, i) => {
        const p = t * 0.42 + i / 7
        const u = p % 1
        const turn = Math.floor(p)
        const k = (i * 4 + turn * 5) % 9
        const [x, z] = cells[k]
        const a = i * 2.4 + turn
        const v = u < 0.55 ? u / 0.55 : 1 - (u - 0.55) / 0.45
        const out = u >= 0.55
        const far = out ? 1 - v : 1 - v * v
        const side = a + (out ? 1.1 : 0)
        e.position.set(x + Math.cos(side) * far * 34 + Math.cos(a) * 9, 32 + far * 52, z + Math.sin(side) * far * 34 + Math.sin(a) * 9)
        e.rotation.set(t * 3, t * 2 + i, 0)
        e.scale.setScalar(Math.min(1, u * 8, (1 - u) * 5) + 0.001)
        if (u > 0.5 && u < 0.68) hit[k] = Math.max(hit[k], 1 - Math.abs(u - 0.57) / 0.11)
      })
      shields.forEach((s, i) => s.scale.setScalar(1 + Math.max(0, hit[i]) * 0.22))
      cores.forEach((c, i) => c.scale.setScalar(1 + Math.sin(t * 3 + i * 0.7) * 0.12))
    })
  },

  'quantum-systems': (g, animate) => {
    // A mapping aircraft rises straight up, tips forward and scans a field strip by strip.
    g.add(box(200, 3, 200, '#8fc07a'))
    const fields: Mesh[] = []
    const tones = ['#c9b45a', '#a9cf7c', '#7fb765', '#dcc873', '#96c26f', '#b8a24c']
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) {
      const f = box(28, 1.4, 28, tones[(i * 2 + r * 3) % 6], -75 + i * 30, 3, -70 + r * 32)
      fields.push(f)
      g.add(f)
    }
    g.add(box(24, 14, 18, '#fff3d6', 64, 4.4, -70), mesh(new ConeGeometry(19, 11, 4).rotateY(Math.PI / 4), '#c5533a', 64, 23.8, -70))
    g.add(tube(15, 16, 1.5, '#d6dde2', -56, 3, 74), tube(12, 12, 1.8, ORANGE, -56, 3, 74), tube(10, 10, 2, '#d6dde2', -56, 3, 74))
    g.add(box(9, 14, 7, DARK, -22, 3, 82), box(12, 16, 8, YELLOW, -22, 17, 82), ball(5.4, '#f0c7a4', -22, 38, 82), box(12, 2, 9, DARK, -30, 24, 80))
    const craft = new Group()
    const body = mesh(new SphereGeometry(6, 20, 14), '#ffffff')
    body.scale.set(1, 0.9, 3.4)
    craft.add(body, box(92, 1.8, 13, '#ffffff', 0, 2, 0), box(12, 2, 13.4, ORANGE, -42, 1.9, 0), box(12, 2, 13.4, ORANGE, 42, 1.9, 0), box(30, 1.4, 8, '#ffffff', 0, 3, -30), box(1.6, 10, 9, ORANGE, 0, 2, -30), ball(3, DARK, 0, -4, 8))
    const pods = [-22, 22].map((x) => {
      const p = new Group()
      p.position.set(x, 3, 8)
      p.add(tube(2.4, 2.4, 9, DARK, 0, -2, 0))
      const blade = box(26, 0.8, 2.2, DARK, 0, 7.5, 0)
      p.add(blade)
      craft.add(p)
      return { p, blade }
    })
    const tail = new Group()
    tail.position.set(0, 8, -34)
    const tailBlade = box(18, 0.8, 2, DARK, 0, 5, 0)
    tail.add(tube(1.8, 1.8, 6, DARK, 0, -1, 0), tailBlade)
    craft.add(tail)
    g.add(craft)
    const fan = mesh(new ConeGeometry(19, 1, 4, 1, true).rotateY(Math.PI / 4), '#9be8ff', 0, 0, 0, 1.02)
    fan.material = mat('#9be8ff', 1.02, DoubleSide).clone()
    ;(fan.material as MeshLambertMaterial).transparent = true
    ;(fan.material as MeshLambertMaterial).opacity = 0.32
    fan.castShadow = fan.receiveShadow = false
    g.add(fan)
    const done = mat('#5fc3ee', 1.01)
    const own = fields.map((f) => f.material)
    const p = new Vector3()
    const q = new Vector3()
    const strip = (u: number, v: Vector3) => {
      const r = Math.min(3, Math.floor(u * 4))
      const w = Math.min(1, u * 4 - r)
      // Each strip ends with a half circle into the next one.
      const x = w < 0.82 ? -86 + (w / 0.82) * 172 : 86 + Math.sin(((w - 0.82) / 0.18) * Math.PI) * 14
      const z = 26 - r * 32 - (w < 0.82 ? 0 : ((1 - Math.cos(((w - 0.82) / 0.18) * Math.PI)) / 2) * 32)
      return v.set(r % 2 ? -x : x, 72, z)
    }
    animate((t) => {
      const u = (t / 26) % 1
      const rise = Math.min(1, u / 0.1)
      const e = rise * rise * (3 - 2 * rise)
      const fly = Math.max(0, Math.min(1, (u - 0.14) / 0.72))
      const home = Math.max(0, (u - 0.86) / 0.14)
      if (u < 0.14) {
        p.set(-56, 10 + e * 62, 74).lerp(strip(0, q), Math.max(0, (u - 0.1) / 0.04))
        craft.rotation.set(0, 1.4, 0)
      } else if (home === 0) {
        strip(fly, p)
        strip(Math.min(1, fly + 0.004), q)
        if (fly < 0.995) craft.rotation.y = Math.atan2(q.x - p.x, q.z - p.z)
      } else {
        const k = Math.min(1, home / 0.55)
        p.copy(strip(1, q)).lerp(q.set(-56, 72, 74), k * k * (3 - 2 * k))
        if (home > 0.55) p.y = 72 - ((home - 0.55) / 0.45) * 62
      }
      craft.position.copy(p)
      // Rotors point up to climb and forward to fly.
      const tip = u < 0.1 || home > 0.55 ? 0 : 1
      pods.forEach(({ p: o, blade }, i) => {
        o.rotation.x += (tip * 1.5 - o.rotation.x) * 0.12
        blade.rotation.y = t * (i ? 21 : -21)
      })
      tail.rotation.x = pods[0].p.rotation.x
      tailBlade.rotation.y = t * 21
      const scan = u > 0.14 && home === 0
      fan.visible = scan
      fan.scale.y = p.y - 6
      fan.position.set(p.x, (p.y + 2) / 2, p.z)
      fields.forEach((f, i) => {
        const r = 3 - Math.floor(i / 6)
        const c = i % 6
        const at = (r + ((r % 2 ? 5 - c : c) + 0.6) / 6.6 * 0.82) / 4
        f.material = u > 0.14 && u < 0.97 && fly > at ? done : own[i]
      })
    })
  },

  deepdrive: (g, animate) => {
    // One stator drives two rotors: one turns inside it, one outside.
    hall(g, 184, 42, 44, '#f3e2d6')
    const motor = new Group()
    motor.position.set(-26, 54, 34)
    motor.rotation.y = -0.62
    const ring = (inner: number, outer: number, depth: number, c: string, z: number) => {
      const m = new Group()
      m.add(mesh(new CylinderGeometry(outer, outer, depth, 48, 1, true).rotateX(Math.PI / 2), c), mesh(new CylinderGeometry(inner, inner, depth, 48, 1, true).rotateX(Math.PI / 2), c))
      ;(m.children[1] as Mesh).material = mat(c, 0.5, DoubleSide)
      for (const k of [-1, 1]) {
        const f = mesh(new RingGeometry(inner, outer, 48), c, 0, 0, (k * depth) / 2)
        f.material = mat(c, 0.5, DoubleSide)
        m.add(f)
      }
      m.position.z = z
      return m
    }
    const outer = new Group()
    outer.add(ring(39, 45, 24, '#5d6f86', 0))
    const inner = new Group()
    inner.add(ring(8, 23, 24, '#5d6f86', 0), mesh(new CylinderGeometry(7, 7, 52, 24).rotateX(Math.PI / 2), LIGHT))
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      const m = box(9, 4, 25, i % 2 ? BLUE : '#e14b4b')
      m.position.set(Math.cos(a) * 38.5, Math.sin(a) * 38.5, 0)
      m.rotation.z = a - Math.PI / 2
      outer.add(m)
      if (i % 2) continue
      const n = box(10, 4, 25, i % 4 ? BLUE : '#e14b4b')
      n.position.set(Math.cos(a) * 22.6, Math.sin(a) * 22.6, 0)
      n.rotation.z = a - Math.PI / 2
      inner.add(n)
    }
    const stator = new Group()
    stator.add(ring(27, 34, 20, '#dfe6ea', 0))
    const coils = Array.from({ length: 15 }, (_, i) => {
      const a = (i / 15) * Math.PI * 2
      const c = mesh(new BoxGeometry(6.4, 6.4, 26), ORANGE, Math.cos(a) * 30.5, Math.sin(a) * 30.5, 0)
      c.rotation.z = a
      stator.add(c)
      return c
    })
    const hot = mat('#ffd45a', 1.02)
    const cold = coils[0].material
    motor.add(outer, stator, inner)
    g.add(motor, box(60, 8, 40, DARK, -26, 0, 34), box(8, 10, 34, '#5d6f86', -26, 6, 34))
    // A car on a test stand with one motor in each rear wheel.
    const car = new Group()
    car.add(box(68, 12, 30, BLUE, 0, 11, 0), box(38, 12, 26, '#cfe6f5', -3, 23, 0), box(34, 2, 27, BLUE, -3, 34, 0), box(2, 4, 24, YELLOW, 34, 15, 0))
    const wheels = [[-21, -15], [-21, 15], [21, -15], [21, 15]].map(([x, z]) => {
      const w = new Group()
      w.position.set(x, 10, z)
      w.add(mesh(new CylinderGeometry(9, 9, 6, 24).rotateX(Math.PI / 2), DARK), mesh(new CylinderGeometry(5.4, 5.4, 6.6, 24).rotateX(Math.PI / 2), x < 0 ? ORANGE : LIGHT), box(1.6, 14, 6.8, DARK, 0, -7, 0))
      car.add(w)
      return w
    })
    g.add(at(car, 62, 7, 46, 0.25), box(86, 6, 46, '#cfd9df', 62, 0, 46))
    animate((t) => {
      const a = t * 1.1
      outer.rotation.z = a
      inner.rotation.z = a
      const n = Math.floor(t * 9)
      coils.forEach((c, i) => (c.material = (i + n) % 5 === 0 ? hot : cold))
      wheels.forEach((w) => (w.rotation.z = -t * 5))
      motor.rotation.y = -0.62 + Math.sin(t * 0.3) * 0.14
      // Pull the parts apart for a moment to show the two rotors.
      const s = Math.max(0, Math.sin(t * 0.45)) ** 2
      outer.position.z = -s * 26
      inner.position.z = s * 34
    })
  },

  robco: (g, animate) => {
    // Modules click together into the arm that a job needs.
    hall(g, 190, 46, 46, '#e8ecf0')
    g.add(tube(17, 19, 10, DARK, -6, 0, 26))
    const arm = new Group()
    arm.position.set(-6, 10, 26)
    g.add(arm)
    const parts: Group[] = []
    const joints: Group[] = []
    let up: Group = arm
    const lengths = [20, 34, 28, 16]
    const shell = ['#ffffff', YELLOW, '#ffffff', YELLOW]
    lengths.forEach((l, i) => {
      const j = new Group()
      j.position.y = i ? lengths[i - 1] : 0
      const part = new Group()
      part.add(mesh(new CylinderGeometry(8.6 - i, 8.6 - i, 19 - i * 2, 22).rotateX(Math.PI / 2), DARK), mesh(new CylinderGeometry(6.6 - i * 0.7, 7.4 - i * 0.7, l - 3, 20), shell[i], 0, l / 2, 0), mesh(new CylinderGeometry(7.4 - i * 0.7, 7.4 - i * 0.7, 2, 20), DARK, 0, l - 1.5, 0))
      j.add(part)
      up.add(j)
      up = j
      parts.push(part)
      joints.push(j)
    })
    const hand = new Group()
    hand.position.y = 16
    hand.add(box(14, 3, 8, DARK), box(3, 9, 6, DARK, -6, 3, 0), box(3, 9, 6, DARK, 6, 3, 0))
    up.add(hand)
    // Spare modules on a rack.
    g.add(box(58, 4, 20, WOOD, -66, 16, 70), box(4, 16, 18, DARK, -92, 0, 70), box(4, 16, 18, DARK, -40, 0, 70))
    for (let i = 0; i < 4; i++) g.add(tube(5.6, 5.6, 15 + (i % 2) * 7, i % 2 ? YELLOW : '#ffffff', -86 + i * 13.4, 20, 70), tube(6.2, 6.2, 3, DARK, -86 + i * 13.4, 20, 70))
    // A pallet with boxes.
    g.add(box(46, 5, 40, WOOD, 62, 0, 40))
    for (let i = 0; i < 6; i++) g.add(box(13.5, 11, 17, i % 2 ? '#c98f4e' : WOOD, 48 + (i % 3) * 14.2, 5, 31 + Math.floor(i / 3) * 18))
    const load = box(13.5, 11, 14, ORANGE)
    g.add(load, box(40, 14, 24, '#5d6f86', 30, 0, 84), box(42, 2, 20, DARK, 30, 14, 84))
    const away = [[-60, 26, 44], [-50, 50, 10], [46, 60, 20], [40, 74, 36]]
    const v = new Vector3()
    animate((t) => {
      const u = (t / 16) % 1
      // First the arm builds itself, then it works, then it comes apart.
      const build = Math.min(1, u / 0.3)
      const leave = Math.max(0, (u - 0.93) / 0.07)
      parts.forEach((p, i) => {
        const w = Math.min(1, Math.max(0, build * 4 - i))
        const f = (1 - (1 - (1 - w) ** 2)) * 1 + leave
        p.position.set(away[i][0] * f, away[i][1] * f * 0.5, away[i][2] * f)
        p.rotation.set(f * 2, f * 1.5, 0)
        p.scale.setScalar(i === 0 || w > 0 ? 1 : 0.001)
      })
      const ready = build >= 1 && leave === 0
      hand.visible = ready
      const s = ready ? Math.sin((u - 0.3) * Math.PI * 8) : 0
      const k = ready ? Math.min(1, (u - 0.3) * 14, (0.93 - u) * 14) : 0
      arm.rotation.y = k * (-0.75 + s * 0.45)
      joints[1].rotation.z = -k * (0.62 + Math.abs(s) * 0.06)
      joints[2].rotation.z = -k * 1.15
      joints[3].rotation.z = -k * 1.25
      g.updateWorldMatrix(true, false)
      hand.updateWorldMatrix(true, false)
      load.visible = ready
      load.position.copy(g.worldToLocal(hand.localToWorld(v.set(0, 14, 0))))
      load.rotation.y = arm.rotation.y
    })
  },

  kitekraft: (g, animate) => {
    // The wing flies figures of eight. Its rotors make the power, the rope brings it down.
    g.add(box(200, 3, 200, '#8fc07a'), tube(22, 24, 3, '#d6dde2', 6, 3, 40), box(24, 14, 20, '#ffffff', 6, 6, 40), box(25, 4, 21, BLUE, 6, 20, 40), tube(5, 6, 9, DARK, 6, 24, 40))
    // An ordinary wind turbine for comparison.
    g.add(tube(2.2, 4.6, 104, '#ffffff', -72, 3, -70), box(7, 6, 15, '#ffffff', -72, 105, -68))
    const rotor = new Group()
    rotor.position.set(-72, 108, -59)
    for (let i = 0; i < 3; i++) {
      const p = new Group()
      p.rotation.z = (i / 3) * Math.PI * 2
      p.add(box(4, 40, 1, '#ffffff'))
      rotor.add(p)
    }
    rotor.add(ball(3.4, '#c9d5dc'))
    g.add(rotor)
    for (let i = 0; i < 12; i++) g.add(tube(1.4, 1.6, 6, WOOD, -90 + ((i * 61) % 180), 3, -88 + ((i * 37) % 50)), ball(7 + (i % 3) * 1.6, i % 2 ? GREEN : '#23794a', -90 + ((i * 61) % 180), 14, -88 + ((i * 37) % 50)))
    g.add(box(30, 16, 24, '#fff3d6', 70, 3, 66), mesh(new ConeGeometry(24, 13, 4).rotateY(Math.PI / 4), '#c5533a', 70, 25.5, 66))
    const lamps = [-7, 7].map((k) => mesh(new BoxGeometry(6, 7, 1), YELLOW, 70 + k, 11, 78.4, 1.02))
    g.add(...lamps)
    const kite = new Group()
    kite.add(box(84, 2.4, 14, '#ffffff', 0, 9, 0), box(84, 2.4, 11, '#ffffff', 0, -9, 0), box(11, 2.6, 14.4, ORANGE, -37, 8.9, 0), box(11, 2.6, 14.4, ORANGE, 37, 8.9, 0))
    const props: Mesh[] = []
    for (const x of [-28, -10, 10, 28]) {
      kite.add(box(2.2, 20, 9, ORANGE, x, -9, 0))
      for (const y of [9, -7]) {
        const b = box(14, 1.6, 1, DARK, 0, -0.8, 0)
        const o = new Group()
        o.position.set(x, y + 1, 10)
        o.add(b, ball(1.8, DARK))
        kite.add(o)
        props.push(b)
      }
    }
    kite.add(box(3, 3, 34, '#ffffff', 0, -2, -22), box(24, 1.8, 8, ORANGE, 0, -1, -38), box(1.8, 14, 8, '#ffffff', 0, 0, -38))
    g.add(kite)
    const rope = mesh(new CylinderGeometry(0.9, 0.9, 1, 6), '#ffffff')
    const pulses = Array.from({ length: 5 }, () => mesh(new SphereGeometry(2.6, 10, 8), YELLOW, 0, 0, 0, 1.02))
    g.add(rope, ...pulses)
    const base = new Vector3(6, 33, 40)
    const p = new Vector3()
    const q = new Vector3()
    const d = new Vector3()
    const up = new Vector3(0, 1, 0)
    const path = (a: number, v: Vector3) => v.set(24 + Math.sin(a) * 58, 122 + Math.sin(a * 2) * 17, -14 + Math.cos(a) * 8)
    animate((t) => {
      const a = t * 0.85
      path(a, p)
      path(a + 0.03, q)
      kite.position.copy(p)
      kite.lookAt(g.localToWorld(q))
      kite.rotateZ(-Math.cos(a) * 0.35)
      props.forEach((b, i) => (b.rotation.z = t * (i % 2 ? 19 : -19)))
      rotor.rotation.z = -t * 0.9
      d.copy(p).sub(base)
      rope.scale.y = d.length()
      rope.position.copy(base).addScaledVector(d, 0.5)
      rope.quaternion.setFromUnitVectors(up, q.copy(d).normalize())
      pulses.forEach((m, i) => m.position.copy(p).addScaledVector(d, -((t * 0.5 + i / 5) % 1)))
      lamps.forEach((l, i) => l.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.06))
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
