import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, Matrix4, Quaternion, SphereGeometry, TorusGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * The shared kit: one small exhibit for each kind of technology. Every company without a scene
 * of its own shows one of these on a plinth. A model is about 48 m wide and at most 56 m tall,
 * stands on y = 0 and faces +z. Each kind is drawn once for all its companies, so 600 of them stay fast.
 */
const B = '#0b74b8', O = '#f28c28', G = '#2f9e5b', Y = '#f6c921', P = '#ff4fa0', D = '#20303f', L = '#eef3f6', W = '#ffffff', S = '#8fb9cf', N = '#ddb47c', R = '#d64545', V = '#7a5bb0', T = '#12968f'

type Turn = [number, number, number]
export type Motion = 'spin' | 'roll' | 'bob' | 'sway' | 'beat'
export type Kit = { still: BufferGeometry | null; moving: BufferGeometry | null; pivot: Vector3; motion: Motion; speed: number }

class Maker {
  still: BufferGeometry[] = []
  loose: BufferGeometry[] = []
  pivot = new Vector3()
  motion: Motion = 'spin'
  speed = 1
  private moving = false

  private add(g: BufferGeometry, c: string, x: number, y: number, z: number, turn: Turn = [0, 0, 0], scale: Turn = [1, 1, 1]) {
    g = g.index ? g.toNonIndexed() : g
    g.deleteAttribute('uv')
    g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...scale)))
    if (this.moving) g.translate(-this.pivot.x, -this.pivot.y, -this.pivot.z)
    const color = new Color(c)
    const n = g.getAttribute('position').count
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) color.toArray(a, i * 3)
    g.setAttribute('color', new BufferAttribute(a, 3))
    ;(this.moving ? this.loose : this.still).push(g)
  }
  /** A box standing on y. */
  box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, turn?: Turn) => this.add(new BoxGeometry(w, h, d), c, x, y + h / 2, z, turn)
  /** A cylinder standing on y; with `turn` it turns around its own middle. */
  tube = (top: number, bottom: number, h: number, c: string, x = 0, y = 0, z = 0, turn?: Turn) => this.add(new CylinderGeometry(top, bottom, h, 18), c, x, y + h / 2, z, turn)
  cone = (r: number, h: number, c: string, x = 0, y = 0, z = 0, turn?: Turn, sides = 18) => this.add(new ConeGeometry(r, h, sides), c, x, y + h / 2, z, turn)
  /** Centered on y. */
  ball = (r: number, c: string, x = 0, y = 0, z = 0, scale?: Turn, turn?: Turn) => this.add(new SphereGeometry(r, 16, 12), c, x, y, z, turn, scale)
  ring = (r: number, t: number, c: string, x = 0, y = 0, z = 0, turn?: Turn, arc = Math.PI * 2) => this.add(new TorusGeometry(r, t, 8, 28, arc), c, x, y, z, turn)
  /** A bar between two points. */
  bar = (a: Turn, b: Turn, r: number, c: string) => {
    const [p, q] = [new Vector3(...a), new Vector3(...b)]
    const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), q.clone().sub(p).normalize()))
    const m = p.clone().add(q).multiplyScalar(0.5)
    this.add(new CylinderGeometry(r, r, p.distanceTo(q), 10), c, m.x, m.y, m.z, [e.x, e.y, e.z])
  }
  /** Everything added after this belongs to the part that moves around the given point. */
  move(motion: Motion, x: number, y: number, z: number, speed = 1) {
    this.moving = true
    this.motion = motion
    this.speed = speed
    this.pivot.set(x, y, z)
  }
}

const Q = Math.PI / 2
const wheels = (k: Maker, xs: number[], z: number, r = 5) => xs.forEach((x) => [-z, z].forEach((s) => k.tube(r, r, 4, D, x, r - 2, s, [Q, 0, 0])))
const body = (k: Maker, c: string, x = 0, z = 0, y = 0) => (k.tube(6, 9, 22, c, x, y, z), k.ball(6.5, '#f0c6a0', x, y + 29, z))
const screen = (k: Maker) => (k.box(12, 4, 12, D), k.box(4, 12, 4, D), k.box(48, 32, 4, D, 0, 11, 0), k.box(43, 27, 1, W, 0, 13.5, 2.4))
const flask = (k: Maker, c: string, x: number, s = 1) => (k.cone(13 * s, 24 * s, c, x, 0, 0), k.tube(3.6 * s, 3.6 * s, 18 * s, L, x, 16 * s, 0), k.tube(5 * s, 5 * s, 3 * s, L, x, 33 * s, 0))
const car = (k: Maker, c: string) => (k.box(46, 11, 21, c, 0, 5, 0), k.box(25, 11, 18, D, -2, 16, 0), k.box(22, 2, 18.4, c, -2, 27, 0), wheels(k, [-14, 14], 10), k.box(1, 4, 14, Y, 23, 9, 0))

const KITS: Record<string, [name: string, about: string, build: (k: Maker) => void]> = {
  arm: ['Robot arms', 'A robot arm bends at several joints, much like a shoulder, elbow and wrist. The hard part today is not strength but touch and judgment: gripping things it has never seen, without a programmer spelling out each move.', (k) => {
    k.tube(12, 15, 8, D)
    k.move('spin', 0, 8, 0, 0.5)
    k.tube(9, 10, 12, O, 0, 8, 0), k.bar([0, 20, 0], [-12, 40, 0], 5.5, O), k.ball(7, D, 0, 20, 0), k.ball(7, D, -12, 40, 0), k.bar([-12, 40, 0], [16, 48, 0], 4.5, O), k.ball(5, D, 16, 48, 0), k.bar([16, 48, 0], [20, 34, 0], 3.5, L), k.box(12, 3, 6, D, 20, 31, 0), k.box(2.5, 9, 5, D, 15.5, 23, 0), k.box(2.5, 9, 5, D, 24.5, 23, 0)
  }],
  rover: ['Mobile robots', 'These robots find their own way with cameras or lasers and a map that they keep updating as they drive. People and obstacles move all the time, so the robot decides again many times each second.', (k) => {
    k.box(38, 12, 26, L, 0, 6, 0), k.box(39, 4, 27, O, 0, 9, 0), wheels(k, [-12, 12], 13, 6), k.box(22, 10, 18, B, -4, 18, 0), k.tube(2, 2, 12, D, 12, 18, 0)
    k.move('spin', 12, 34, 0, 1.4)
    k.box(12, 8, 9, D, 12, 30, 0), k.ball(2.6, Y, 9, 34, 5), k.ball(2.6, Y, 15, 34, 5)
  }],
  drone: ['Drones', 'A drone holds itself in the air by changing the speed of each rotor hundreds of times a second. Software reads the motion sensors and keeps it level, even in wind.', (k) => {
    k.tube(1.5, 1.5, 22, S)
    k.move('bob', 0, 30, 0, 1.6)
    k.box(20, 9, 14, D, 0, 26, 0), k.ball(5, B, 0, 26, 8)
    for (const x of [-18, 18]) for (const z of [-15, 15]) k.bar([0, 31, 0], [x, 33, z], 1.6, D), k.tube(10, 10, 1.4, S, x, 35, z), k.tube(2, 2, 5, O, x, 32, z)
  }],
  rocket: ['Rockets and engines', 'A rocket carries its own oxygen, so its engine also works where there is no air. Most of its weight at launch is fuel; the satellite on top is a small part.', (k) => {
    k.box(34, 3, 34, D), k.box(4, 46, 4, R, -19, 3, 0), k.box(12, 2, 3, R, -13, 34, 0)
    k.move('bob', 0, 6, 0, 0.8)
    k.tube(8, 8, 32, W, 0, 8, 0), k.cone(8, 14, O, 0, 40, 0), k.tube(4, 7, 5, D, 0, 3, 0), k.tube(8.2, 8.2, 4, B, 0, 26, 0)
    for (const a of [0, 1, 2]) k.box(3, 11, 9, O, Math.sin(a * 2.1) * 9, 8, Math.cos(a * 2.1) * 9, [0, a * 2.1, 0])
  }],
  satellite: ['Satellites', 'A satellite falls around the Earth so fast that it never lands. In a low orbit it circles the planet in about 90 minutes and draws its power from sunlight.', (k) => {
    k.tube(1.5, 1.5, 24, S)
    k.move('spin', 0, 34, 0, 0.5)
    k.box(14, 18, 14, '#e0a92e', 0, 25, 0), k.box(22, 14, 1.5, B, -19, 27, 0), k.box(22, 14, 1.5, B, 19, 27, 0), k.box(1, 14, 2, W, -19, 27, 0), k.box(1, 14, 2, W, 19, 27, 0), k.cone(8, 6, W, 0, 32, 11, [-Q, 0, 0]), k.bar([0, 34, 10], [0, 34, 20], 0.8, D)
  }],
  plane: ['Aircraft', 'Wings lift a plane because they push air downward as it moves forward. The rest is about weight, drag and the energy that the plane has to carry.', (k) => {
    k.tube(1.5, 1.5, 24, S)
    k.move('bob', 0, 30, 0, 1)
    k.ball(6.5, W, 0, 30, 0, [4, 1, 1]), k.box(13, 2, 54, B, 2, 29, 0), k.box(7, 1.6, 22, B, -21, 31, 0), k.box(8, 12, 1.6, O, -22, 31, 0), k.box(6, 3, 8, D, 16, 32, 0)
    for (const z of [-16, 16]) k.tube(2.4, 2.4, 9, D, 9, 25, z, [0, 0, Q]), k.tube(8, 8, 1, S, 14, 29, z, [0, 0, Q])
  }],
  vtol: ['Vertical flight', 'These aircraft rise like a helicopter on many small rotors, then fly forward on wings, which takes much less energy. No runway is needed.', (k) => {
    k.tube(12, 14, 2, Y)
    k.move('bob', 0, 26, 0, 1.2)
    k.ball(8, W, 0, 26, 0, [2.2, 1, 1]), k.ball(6, D, 9, 28, 0, [1.2, 0.9, 0.9]), k.box(9, 2, 52, O, 0, 33, 0), k.box(7, 2, 24, O, -20, 31, 0)
    for (const z of [-22, -11, 11, 22]) k.tube(8, 8, 1, S, 9, 36, z), k.tube(1.5, 1.5, 4, D, 9, 33, z)
  }],
  kite: ['Kites at work', 'Wind blows harder and steadier high up. A kite reaches it with a rope instead of a tower, and flies loops to pull harder than its size suggests.', (k) => {
    k.box(34, 8, 15, B, -4, 2, 0), k.box(12, 9, 11, W, -12, 10, 0), k.box(44, 2, 26, S)
    k.move('sway', 4, 10, 0, 1.1)
    k.bar([4, 10, 0], [10, 46, -4], 0.6, D), k.bar([4, 10, 0], [10, 46, 8], 0.6, D), k.ring(17, 3.4, O, 10, 38, 0, [0, Q, 0], Math.PI), k.ring(17, 1.6, Y, 13, 38, 0, [0, Q, 0], Math.PI)
  }],
  ship: ['Ships and ports', 'Most goods travel by sea in steel boxes of one standard size. That standard is what lets cranes, trucks and robots all handle them.', (k) => {
    k.box(50, 2, 28, S), k.box(44, 9, 17, B, 0, 1, 0), k.cone(8.5, 8, B, 25, 1.5, 0, [0, 0, -Q]), k.box(9, 16, 14, W, -17, 10, 0)
    k.move('bob', 0, 10, 0, 1)
    ;[O, G, R, Y].forEach((c, i) => k.box(13, 7, 12, c, i % 2 ? 11 : -3, 10 + Math.floor(i / 2) * 7.4, 0))
  }],
  train: ['Trains', 'A train at speed needs a kilometer or more to stop, farther than its driver can see at night. A self-driving train has to spot trouble that early.', (k) => {
    for (const z of [-8, 8]) k.box(52, 2, 2, D, 0, 2, z)
    for (let x = -22; x <= 22; x += 11) k.box(4, 2, 24, N, x)
    k.move('bob', 0, 4, 0, 2.4)
    k.box(42, 19, 18, R, -4, 6, 0), k.cone(12, 12, R, 17, 9.5, 0, [0, 0, -Q], 4), k.box(38, 7, 18.6, D, -5, 14, 0), k.box(38, 2, 19, W, -5, 9, 0)
  }],
  bus: ['Buses', 'One bus can take the place of dozens of cars. Software helps by showing when it comes and by finding faults before it breaks down.', (k) => {
    k.box(50, 20, 19, G, 0, 6, 0), k.box(46, 8, 19.6, D, 0, 15, 0), k.box(50, 2, 19.2, W, 0, 26, 0), wheels(k, [-15, 15], 9), k.box(1, 4, 12, Y, 25, 22, 0)
    k.move('sway', -20, 28, 14, 1)
    k.tube(1, 1, 34, D, -20, 0, 16), k.ball(5.5, Y, -20, 36, 16, [1, 1, 0.3])
  }],
  truck: ['Trucks', 'Road freight runs on tight schedules and long hours. Batteries, routing and self-driving software all aim at the same goal: fewer empty and wasted miles.', (k) => {
    k.box(34, 24, 20, W, -8, 7, 0), k.box(34, 5, 20.5, B, -8, 13, 0), k.box(13, 18, 19, O, 17, 5, 0), k.box(3, 8, 17, D, 23, 14, 0), wheels(k, [-18, -8, 16], 10)
    k.move('bob', 17, 28, 0, 1.4)
    k.tube(4, 4, 4, D, 17, 26, 0), k.ball(3, Y, 17, 31, 0)
  }],
  car: ['Cars', 'A modern car is a network of computers on wheels. More and more of what sets one car apart is software that can change after it is sold.', (k) => {
    car(k, B)
    k.move('spin', -2, 32, 0, 1.4)
    k.tube(5, 5, 5, L, -2, 29, 0), k.box(3, 3, 6, O, 2, 30, 0)
  }],
  van: ['Camper vans', 'A camper van is a small home that parks. Sharing one makes sense because most of them stand still most of the year.', (k) => {
    k.box(44, 13, 20, T, 0, 5, 0), k.box(38, 13, 19, W, -3, 18, 0), k.box(28, 7, 19.6, D, -4, 21, 0), wheels(k, [-13, 13], 9), k.box(30, 2, 12, N, 0, 0, 20), k.box(26, 1.5, 15, O, -6, 28, 16, [0.25, 0, 0])
    k.move('sway', 16, 0, 20, 1.3)
    k.cone(4, 9, O, 17, 0, 20), k.cone(2.4, 6, Y, 17, 0, 22)
  }],
  bike: ['Bikes', 'A bike is the most efficient way for a person to move. A small motor or a good second-hand market brings more people onto one.', (k) => {
    k.bar([-15, 13, 0], [-4, 31, 0], 1.6, O), k.bar([-4, 31, 0], [12, 31, 0], 1.6, O), k.bar([-3, 14, 0], [12, 31, 0], 1.6, O), k.bar([-3, 14, 0], [-4, 34, 0], 1.6, O), k.bar([-15, 13, 0], [-3, 14, 0], 1.6, O), k.bar([12, 36, 0], [16, 13, 0], 1.6, D), k.box(9, 2.5, 4, D, -4, 34, 0), k.bar([12, 36, -7], [12, 36, 7], 1.3, D), k.ring(12, 1.6, D, -15, 13, 0), k.ball(4, B, -3, 14, 0)
    k.move('roll', 16, 13, 0, 1)
    k.ring(12, 1.6, D, 16, 13, 0), k.box(1, 22, 1, S, 16, 2, 0), k.box(22, 1, 1, S, 16, 12.5, 0)
  }],
  gondola: ['Travel above the street', 'Moving people above the traffic needs only posts on the ground. The open question is less the technology than who builds the first long line.', (k) => {
    for (const x of [-20, 20]) k.tube(2, 3, 46, L, x, 0, -6)
    k.box(52, 3, 5, D, 0, 45, -6)
    k.move('sway', 0, 45, -2, 1)
    k.bar([0, 45, -6], [0, 33, 0], 1.3, D), k.box(22, 18, 16, O, 0, 15, 0), k.box(18, 9, 16.6, D, 0, 21, 0), k.box(23, 2, 17, W, 0, 32, 0)
  }],
  charger: ['Car charging', 'The car is rarely the limit; the wires in the building or street often are. Smart chargers share the power that is there, or keep a battery of their own.', (k) => {
    k.box(16, 38, 12, L, -14, 0, 0), k.box(11, 9, 1, B, -14, 25, 6.4), k.ring(8, 1.4, D, -2, 18, 2, [0, 0, Math.PI], Math.PI), k.box(24, 9, 17, G, 16, 5, 0), k.box(13, 8, 15, D, 17, 14, 0), wheels(k, [9, 23], 8, 4)
    k.move('beat', -14, 45, 0, 2)
    k.box(3.5, 9, 3, Y, -12.6, 45, 0, [0, 0, -0.35]), k.box(3.5, 9, 3, Y, -15.4, 39, 0, [0, 0, -0.35]), k.box(8, 2.6, 3, Y, -14, 45, 0)
  }],
  parking: ['Parking', 'Drivers looking for a space add traffic to every city center. Cameras or sensors that know what is free can cut the search, and the ticket machine.', (k) => {
    k.box(50, 2, 36, D), k.box(1.5, 0.6, 26, W, -8, 2, 2), k.box(1.5, 0.6, 26, W, 9, 2, 2), k.box(12, 7, 22, R, -17, 4, 2), k.box(10, 5, 11, D, -17, 11, 0)
    k.move('bob', 16, 20, -8, 1)
    k.tube(1.4, 1.4, 26, S, 16, 2, -8), k.box(19, 19, 3, B, 16, 27, -8), k.box(3, 13, 1, W, 12.5, 30, -6), k.ring(3.4, 1.4, W, 16.5, 39.5, -6)
  }],
  motor: ['Motors and motion', 'Electric motors turn current into movement through magnets. Small gains count: a lighter, more efficient motor also needs a smaller battery.', (k) => {
    k.box(34, 5, 26, D), k.tube(17, 17, 22, B, 0, 14, -4, [Q, 0, 0])
    for (let i = 0; i < 8; i++) k.box(3, 3, 20, S, Math.cos((i * Math.PI) / 4) * 18, 23.5 + Math.sin((i * Math.PI) / 4) * 18, -4)
    k.move('roll', 0, 25, 9, 1.6)
    k.tube(13, 13, 3, O, 0, 23.5, 9, [Q, 0, 0]), k.box(4, 20, 2, W, 0, 15, 11), k.box(20, 4, 2, W, 0, 23, 11), k.tube(3, 3, 12, D, 0, 19, 13, [Q, 0, 0])
  }],
  battery: ['Batteries', 'A battery stores energy by moving ions from one side to the other and back. Old car batteries still hold plenty for a building that does not care about weight.', (k) => {
    for (const [i, x] of [-16, 0, 16].entries()) k.tube(6.5, 6.5, 32, i === 1 ? G : L, x, 0, 0), k.tube(6.7, 6.7, 8, D, x, 0, 0), k.tube(3, 3, 3, '#e0a92e', x, 32, 0)
    k.move('beat', 0, 45, 0, 1.6)
    k.box(5, 12, 4, Y, 2, 44, 0, [0, 0, -0.35]), k.box(5, 12, 4, Y, -2, 36, 0, [0, 0, -0.35]), k.box(11, 3.4, 4, Y, 0, 44, 0)
  }],
  field: ['Farming and fields', 'Farmland is asked to do more at once: grow food, hold carbon and sometimes make power. Tools here try to add one use without losing the other.', (k) => {
    k.box(50, 3, 40, '#8d6b3f')
    for (let x = -20; x <= 20; x += 8) for (let z = -14; z <= 14; z += 9) k.cone(2.6, 9, G, x, 3, z)
    for (const x of [-16, 16]) k.tube(1.2, 1.2, 24, S, x, 3, 0)
    k.move('sway', 0, 28, 0, 0.7)
    k.box(46, 1.6, 20, B, 0, 28, 0, [0.4, 0, 0]), k.box(1, 1.9, 20, W, -8, 28, 0, [0.4, 0, 0]), k.box(1, 1.9, 20, W, 8, 28, 0, [0.4, 0, 0])
  }],
  tree: ['Forests and nature', 'You cannot protect what you cannot measure. Pictures from the air, sensors and even birdsong turn a forest into numbers that people can act on.', (k) => {
    k.box(48, 3, 38, '#7fb069'), k.cone(10, 22, G, -14, 16, -6), k.cone(12, 20, G, -14, 8, -6), k.tube(2, 2, 8, '#8d6b3f', -14, 3, -6), k.tube(2.4, 3, 18, '#8d6b3f', 11, 3, 0), k.ball(13, '#4faa5f', 11, 30, 0), k.ball(9, G, 18, 24, 5), k.cone(7, 16, G, -2, 5, 11)
    k.move('sway', 4, 40, 6, 1.6)
    k.ball(3.4, O, 4, 42, 6), k.cone(1.2, 4, Y, 7.5, 40, 6, [0, 0, -Q]), k.box(6, 1, 3, O, 0, 42, 6)
  }],
  plant: ['New chemistry', 'Fuels, plastics and other basic materials are usually made from oil and gas. These plants start from air, waste, green power or microbes instead.', (k) => {
    k.box(50, 3, 36, S), k.tube(8, 8, 34, L, -14, 3, -4), k.ball(8, L, -14, 37, -4), k.tube(10, 10, 20, G, 11, 3, -4), k.ball(10, G, 11, 23, -4, [1, 0.6, 1]), k.bar([-14, 30, 4], [11, 16, 5], 1.6, O), k.bar([-14, 10, 5], [11, 8, 7], 1.6, B), k.tube(3, 3, 26, D, 21, 3, 9)
    k.move('bob', 21, 34, 9, 1.4)
    k.ball(4, W, 21, 34, 9), k.ball(5.5, W, 18, 41, 7), k.ball(4.5, W, 22, 48, 9)
  }],
  turbine: ['Wind power', 'Double the wind speed and a turbine gets eight times the energy. That is why height, blade length and healthy blades matter so much.', (k) => {
    k.box(40, 3, 32, '#7fb069'), k.tube(1.8, 3.2, 38, W, 0, 3, 0), k.box(6, 6, 11, L, 0, 38, 0)
    k.move('roll', 0, 41, 7, 1.2)
    k.ball(3, D, 0, 41, 7)
    for (let i = 0; i < 3; i++) k.box(3.4, 20, 1.2, W, Math.sin((i * 2 * Math.PI) / 3) * 11, 31 + Math.cos((i * 2 * Math.PI) / 3) * 11, 7, [0, 0, (-i * 2 * Math.PI) / 3])
  }],
  drill: ['Below the ground', 'A few kilometers down, rock is hot enough to heat a city. Reaching it is the cost, and most of that cost is worn-out drill bits.', (k) => {
    k.box(44, 12, 34, '#a9835a'), k.box(44, 3, 34, '#7fb069', 0, 12, 0)
    for (const [x, z] of [[-11, -9], [11, -9], [-11, 9], [11, 9]]) k.bar([x, 15, z], [x * 0.3, 52, z * 0.3], 1.3, R)
    k.box(9, 3, 9, D, 0, 50, 0), k.box(14, 10, 10, O, 17, 15, 10)
    k.move('spin', 0, 0, 0, 3)
    k.tube(2, 2, 34, S, 0, 16, 0), k.cone(5, 9, D, 0, 14, 0, [Math.PI, 0, 0], 6)
  }],
  thermostat: ['Heating', 'Heating is the largest part of a home\'s energy use in Germany. Turning it down when nobody is home is the easiest saving there is.', (k) => {
    k.box(40, 40, 6, W, 0, 2, 0), k.tube(15, 15, 4, D, 0, 20, 4, [Q, 0, 0])
    k.move('roll', 0, 22, 7, 0.4)
    k.ring(14, 2, O, 0, 22, 7, [0, 0, 0.6], 4.2), k.box(2.4, 11, 1.6, W, 0, 22, 7)
  }],
  house: ['Buildings and homes', 'Buildings stand for decades, so every fix pays off slowly and for a long time. Knowing which house to change first is half the work.', (k) => {
    k.box(44, 3, 36, '#7fb069'), k.box(28, 20, 24, W, -2, 3, 0), k.cone(23, 15, R, -2, 23, 0, [0, Math.PI / 4, 0], 4), k.box(7, 12, 1, B, 4, 3, 12.4), k.box(8, 7, 1, S, -9, 10, 12.4)
    k.move('bob', 18, 8, 10, 1.4)
    k.box(9, 9, 7, L, 18, 3, 10), k.tube(3.6, 3.6, 1, D, 18, 7, 14, [Q, 0, 0])
  }],
  crane: ['Construction', 'Building sites still run largely on paper and phone calls. Cameras, software and robots bring the kind of overview that factories have had for years.', (k) => {
    k.box(48, 3, 36, N), k.box(20, 14, 18, L, -12, 3, 2), k.box(20, 3, 18, S, -12, 17, 2)
    for (const x of [-19, -12, -5]) k.box(2, 9, 2, S, x, 20, 9)
    k.box(5, 44, 5, Y, 14, 3, -4)
    k.move('spin', 14, 47, -4, 0.35)
    k.box(38, 3.4, 4, Y, 4, 47, -4), k.box(9, 6, 7, D, 24, 44, -4), k.bar([-9, 47, -4], [-9, 32, -4], 0.6, D), k.box(8, 5, 6, O, -9, 28, -4)
  }],
  factory: ['Making things', 'In a factory, seconds and tiny faults add up. Sensors and software show where time is lost and which part will fail next.', (k) => {
    k.box(48, 3, 36, S), k.box(40, 16, 24, L, 0, 3, -2)
    for (const x of [-13, 0, 13]) k.box(13, 8, 24, B, x, 18, -2, [0, 0, 0.35])
    k.tube(3, 4, 32, R, 18, 3, -10), k.box(8, 9, 1, D, -10, 3, 10.4)
    k.move('roll', 6, 11, 12, 1)
    k.ring(5, 1.8, O, 6, 11, 12)
    for (let i = 0; i < 6; i++) k.box(3, 3, 2.4, O, 6 + Math.cos((i * Math.PI) / 3) * 7, 9.5 + Math.sin((i * Math.PI) / 3) * 7, 12)
  }],
  warehouse: ['Storage robots', 'Shelves packed to the ceiling need no aisles for people if robots do the fetching. That fits a warehouse into a basement in the middle of town.', (k) => {
    for (const x of [-20, 0, 20]) k.box(2.4, 42, 18, D, x)
    for (const y of [4, 17, 30]) k.box(42, 2, 18, S, 0, y, 0)
    ;[O, G, Y, B, P, N].forEach((c, i) => k.box(12, 8, 13, c, i % 2 ? 10 : -10, 6 + Math.floor(i / 2) * 13, 0))
    k.move('bob', 0, 20, 14, 0.7)
    k.box(14, 6, 9, L, 0, 18, 14), k.box(8, 5, 6, R, 0, 24, 14)
  }],
  laser: ['Light as a tool', 'Laser light marches in step, so it can be focused to a point or used as a ruler finer than any other. Munich has several labs that lead the world in it.', (k) => {
    k.box(50, 4, 30, D), k.box(18, 11, 11, L, -15, 8, 0), k.box(3, 14, 3, S, -20, 4, 0), k.box(3, 14, 3, S, -10, 4, 0), k.box(2.5, 18, 12, S, 17, 4, 0, [0, 0.7, 0]), k.bar([-6, 14, 0], [17, 14, 0], 1, R), k.bar([17, 14, 0], [17, 46, 0], 1, R)
    k.move('beat', 17, 46, 0, 3)
    k.ball(4.6, P, 17, 46, 0), k.ring(8, 0.8, P, 17, 46, 0)
  }],
  atoms: ['Working with atoms', 'Single atoms of one kind are all exactly alike, which makes them perfect building blocks. Light can hold them still and also read them out.', (k) => {
    k.tube(16, 19, 6, D), k.tube(3, 3, 10, S, 0, 6, 0)
    k.move('spin', 0, 32, 0, 0.9)
    k.ball(6, R, 0, 32, 0), k.ball(5, B, 5, 35, 3), k.ball(5, B, -4, 29, -3)
    for (const a of [0, 1, 2]) k.ring(20, 0.9, V, 0, 32, 0, [Q, a * 1.05 - 1.05, 0]), k.ball(2.8, Y, Math.cos(a * 2.1) * 20 * Math.cos(a * 1.05 - 1.05), 32, Math.sin(a * 2.1) * 4)
  }],
  cryostat: ['Extreme cold', 'Some quantum chips work only near absolute zero, colder than outer space. A cooler like this hangs its chip at the lowest and coldest plate.', (k) => {
    for (const x of [-20, 20]) k.box(4, 54, 4, D, x)
    k.box(46, 4, 14, D, 0, 52, 0)
    ;[[16, 45], [14, 35], [11, 25], [8, 15]].forEach(([r, y]) => k.tube(r, r, 2.4, '#e0a92e', 0, y, 0))
    for (const [x, z] of [[-6, 0], [6, 0], [0, 6]]) k.tube(0.9, 0.9, 36, '#d98a4a', x, 16, z)
    k.move('spin', 0, 8, 0, 1)
    k.box(9, 3, 9, B, 0, 9, 0), k.box(5, 1, 5, Y, 0, 8, 0)
  }],
  fusion: ['Fusion', 'Fusion joins light atoms, as the sun does. The fuel must be hotter than the sun\'s core and touch no wall, so magnets or lasers have to hold it.', (k) => {
    k.tube(20, 22, 5, D)
    k.move('spin', 0, 24, 0, 0.5)
    k.ring(15, 4, P, 0, 24, 0, [Q, 0, 0])
    for (let i = 0; i < 9; i++) { const a = (i * 2 * Math.PI) / 9; k.ring(7.5, 1.8, i % 2 ? B : S, Math.cos(a) * 15, 24, Math.sin(a) * 15, [0, -a, i * 0.4]) }
  }],
  diamond: ['Diamond sensors', 'A missing atom in a diamond reacts to the faintest magnetic field and answers with light. That makes a flawed diamond one of the finest sensors there is.', (k) => {
    k.tube(12, 16, 8, D), k.tube(3, 6, 8, S, 0, 8, 0)
    k.move('spin', 0, 32, 0, 0.9)
    k.cone(17, 20, '#a8e3f5', 0, 15, 0, [Math.PI, 0, 0], 8), k.tube(10, 17, 8, '#d3f3fb', 0, 35, 0), k.ball(3, P, 0, 34, 0)
  }],
  chip: ['Chips', 'A chip carries billions of switches on a piece of silicon the size of a fingernail. Moving data between them now costs more energy than the math itself.', (k) => {
    k.box(40, 4, 40, G), k.box(28, 5, 28, D, 0, 4, 0)
    for (let i = -12; i <= 12; i += 8) for (const s of [-17, 17]) k.box(3, 3, 6, '#e0a92e', i, 4, s), k.box(6, 3, 3, '#e0a92e', s, 4, i)
    k.move('bob', 0, 20, 0, 1.4)
    k.box(18, 4, 18, S, 0, 16, 0), k.box(11, 1.4, 11, B, 0, 20, 0), k.box(5, 1.4, 5, Y, 0, 21, 0)
  }],
  sensor: ['Sensors', 'A sensor turns the world into numbers: distance, pressure, sound. Machines are only as smart as what they can sense.', (k) => {
    k.tube(13, 16, 5, D), k.tube(2.4, 3, 24, S, 0, 5, 0)
    k.move('spin', 0, 32, 0, 0.8)
    k.ball(15, L, 0, 36, 0, [1, 1, 0.35], [-0.35, 0, 0]), k.ball(11, B, 0, 37, 3, [1, 1, 0.3], [-0.35, 0, 0]), k.bar([0, 37, 4], [0, 42, 15], 1, D), k.ball(2.6, O, 0, 42, 15)
  }],
  lab: ['In the lab', 'Much of biology and chemistry is measurement: how much of what, and does it stick. Better tools let one lab ask thousands of questions at once.', (k) => {
    k.box(48, 3, 28, S), flask(k, T, -11, 1), k.box(3, 32, 3, D, 14, 3, -7), k.box(16, 2, 9, D, 14, 26, -3)
    ;[P, Y, B].forEach((c, i) => k.tube(2, 2, 20, c, 9 + i * 5, 9, 0))
    k.move('bob', -11, 12, 0, 1.8)
    k.ball(2.6, W, -11, 41, 0), k.ball(1.8, W, -8, 46, 0), k.ball(3, W, -13, 49, 0)
  }],
  dna: ['Genes and proteins', 'DNA is the plan and proteins are the workers of every cell. Reading, changing or even folding these molecules opens treatments that pills could not reach.', (k) => {
    k.tube(13, 16, 5, D)
    k.move('spin', 0, 5, 0, 0.9)
    for (let i = 0; i < 12; i++) { const a = i * 0.56, y = 8 + i * 4; const [x, z] = [Math.cos(a) * 11, Math.sin(a) * 11]; k.ball(3, B, x, y, z), k.ball(3, O, -x, y, -z), k.bar([x, y, z], [-x, y, -z], 0.9, L) }
  }],
  pill: ['Medicines', 'A new medicine takes about ten years and must pass three rounds of tests in people. Most candidates fail on the way, so the early science matters.', (k) => {
    k.tube(16, 18, 4, D), k.tube(7, 7, 2, W, -13, 4, 10), k.tube(5, 5, 2, Y, 15, 4, 9)
    k.move('sway', 0, 6, 0, 1)
    k.tube(8, 8, 15, R, 0, 27, 0, [0, 0, 0.5]), k.ball(8, R, -7, 40, 0), k.tube(8, 8, 15, W, 0, 15, 0, [0, 0, 0.5]), k.ball(8, W, 5, 14, 0), k.ball(8, W, 0, 24, 0)
  }],
  clinic: ['Care', 'Nurses and doctors spend a large share of the day on forms. Many companies here try to give that time back to patients.', (k) => {
    k.box(46, 3, 34, '#7fb069'), k.box(34, 24, 22, W, 0, 3, 0), k.box(36, 3, 24, T, 0, 27, 0), k.box(8, 12, 1, B, 0, 3, 11.4)
    for (const x of [-11, 11]) k.box(7, 6, 1, S, x, 15, 11.4)
    k.move('beat', 0, 42, 0, 1.2)
    k.box(5, 17, 5, R, 0, 33, 0), k.box(17, 5, 5, R, 0, 39, 0)
  }],
  heart: ['The heart', 'The heart beats about 100,000 times a day without a break. Repairing it through a thin tube spares patients open surgery.', (k) => {
    k.tube(13, 16, 6, D)
    k.move('beat', 0, 28, 0, 2.2)
    k.ball(11, R, -7.5, 33, 0), k.ball(11, R, 7.5, 33, 0), k.cone(17.6, 24, R, 0, 6, 0, [Math.PI, 0, 0]), k.tube(4, 4, 12, B, -4, 40, -2, [0, 0, 0.3]), k.tube(4, 4, 12, P, 5, 40, -2, [0, 0, -0.3])
  }],
  lungs: ['The lungs', 'Spread out flat, the lungs would cover about half a tennis court. That makes breathing a fast way to bring medicine into the body.', (k) => {
    k.tube(13, 16, 5, D), k.tube(2.6, 2.6, 24, L, 0, 30, 0), k.bar([0, 34, 0], [-9, 28, 0], 2, L), k.bar([0, 34, 0], [9, 28, 0], 2, L)
    k.move('beat', 0, 24, 0, 0.8)
    k.ball(9, P, -12, 23, 0, [1, 1.8, 0.8]), k.ball(9, P, 12, 23, 0, [1, 1.8, 0.8])
  }],
  brain: ['The brain', 'Brain cells talk in tiny electric pulses. Reading or nudging them from outside can treat illness where drugs do little.', (k) => {
    k.tube(13, 16, 5, D), k.tube(4, 5, 12, '#f0c6a0', 0, 5, 0)
    k.move('bob', 0, 30, 0, 1)
    k.ball(15, '#f5a3b7', -5, 31, 0, [0.8, 0.9, 1.1]), k.ball(15, '#f5a3b7', 5, 31, 0, [0.8, 0.9, 1.1]), k.ring(13, 1.2, P, -5, 33, 0, [0, Q, 0.3]), k.ring(13, 1.2, P, 5, 33, 0, [0, Q, -0.3]), k.ball(2.6, Y, -9, 42, 7), k.ball(2.6, Y, 8, 43, 5), k.ball(2.6, B, 0, 38, 14)
  }],
  eye: ['Sight', 'The retina is a piece of the brain that light can reach. Damage there was long final; gene therapy and early scans are changing that.', (k) => {
    k.tube(13, 16, 5, D), k.tube(3, 4, 6, S, 0, 5, 0)
    k.move('sway', 0, 29, 0, 0.8)
    k.ball(18, W, 0, 29, 0), k.ball(11, B, 0, 30, 10, [1, 1, 0.8]), k.ball(6, D, 0, 31, 15), k.ball(2, W, 3, 34, 20)
  }],
  scan: ['Looking inside', 'Magnets, sound or light can show the inside of a body without a cut. Software now helps to spot what a tired eye might miss.', (k) => {
    k.box(34, 4, 20, D), k.ring(17, 6.5, L, 0, 26, -4), k.ring(17, 1.4, B, 0, 26, 3)
    k.move('bob', 0, 20, 8, 0.7)
    k.box(13, 3, 40, B, 0, 17, 6), k.box(10, 5, 30, '#f0c6a0', 0, 20, 7), k.ball(4.6, '#f0c6a0', 0, 23, 25)
  }],
  microscope: ['Seeing the very small', 'Light microscopes once stopped at details of 200 nanometers. New tricks with mirrors, dyes and math go far below that, down to single molecules.', (k) => {
    k.box(32, 5, 28, D), k.box(7, 36, 8, D, 0, 5, -10), k.box(22, 2.4, 18, S, 0, 17, 2), k.box(12, 1, 6, T, 0, 19.4, 3)
    k.move('bob', 0, 34, 0, 0.9)
    k.tube(5, 5, 20, L, 0, 31, 3), k.tube(3, 2, 7, O, 0, 24, 3), k.tube(4, 4, 6, D, 0, 51, 3), k.box(7, 6, 14, D, 0, 37, -4)
  }],
  watch: ['Wearables', 'A sensor on the wrist sees every day, not just the one day at the doctor\'s. The value lies in noticing slow change.', (k) => {
    k.tube(13, 16, 4, D), k.ring(17, 4, B, 0, 24, 0, [0, Q, 0]), k.box(20, 24, 6, D, 0, 24, 15), k.box(16, 19, 1, W, 0, 26.5, 18.4)
    k.move('beat', 0, 36, 19, 2)
    k.ball(3, R, -2.3, 37, 19), k.ball(3, R, 2.3, 37, 19), k.cone(4.6, 7, R, 0, 29, 19, [Math.PI, 0, 0])
  }],
  shoe: ['Movement', 'The way someone walks says a lot about joints, balance and healing. Pressure sensors under the foot make it measurable.', (k) => {
    k.box(48, 3, 24, S), k.box(38, 4, 13, W, 0, 3, 0), k.box(16, 17, 12.4, O, -10, 7, 0), k.ball(8, O, 8, 9, 0, [1.4, 0.9, 0.78]), k.box(12, 2, 9, W, 1, 15, 0, [0, 0, -0.5])
    k.move('bob', 0, 34, 0, 1.6)
    ;[P, Y, B].forEach((c, i) => k.tube(3, 3, 1.5, c, -13 + i * 12, 32 + i * 3, 0))
  }],
  glasses: ['Smart glasses', 'For people who cannot use their hands, a nod can steer. Sensors in the glasses read the head and send it on to the wheels.', (k) => {
    k.tube(13, 16, 4, D), k.ball(12, '#f0c6a0', 0, 27, -6), k.tube(4, 5, 12, '#f0c6a0', 0, 4, -6)
    k.move('sway', 0, 28, 0, 1)
    k.ring(6.5, 1.6, D, -8, 28, 7), k.ring(6.5, 1.6, D, 8, 28, 7), k.box(4, 2, 2, D, 0, 28, 7), k.box(2, 2, 18, D, -15, 29, -2), k.box(2, 2, 18, D, 15, 29, -2), k.box(5, 4, 7, B, 15, 30, 3)
  }],
  gym: ['Training', 'Muscles grow when they are challenged just beyond what they know. Sensors and apps can set that point for each person.', (k) => {
    k.box(46, 3, 28, D), body(k, B, 0, -4, 3)
    k.move('bob', 0, 42, 0, 1.8)
    k.bar([-24, 42, 0], [24, 42, 0], 1.2, S)
    for (const x of [-20, 20]) k.tube(10, 10, 4, O, x, 40, 0, [0, 0, Q]), k.tube(7, 7, 4, D, x * 1.22, 40, 0, [0, 0, Q])
  }],
  brush: ['Everyday care', 'Small things used twice a day matter more than gadgets used once. Good design keeps people doing it.', (k) => {
    k.tube(12, 14, 4, D)
    k.move('sway', 0, 4, 0, 2)
    k.tube(5, 6, 30, W, 0, 4, 0), k.tube(2, 3, 10, L, 0, 34, 0), k.box(6, 11, 5, T, 0, 42, 0), k.box(5, 9, 5, W, 0, 43, 4.6), k.ball(2, B, 0, 24, 6)
  }],
  bowl: ['Food', 'What people eat drives a large share of farming and climate damage. Taste decides whether better food wins.', (k) => {
    k.tube(20, 22, 3, N), k.tube(19, 9, 13, W, 0, 3, 0), k.tube(17, 17, 2, G, 0, 15, 0), k.ball(5, R, -6, 18, 3), k.ball(5, Y, 5, 18, -4), k.ball(4, O, 6, 18, 6), k.ball(4, P, -3, 18, -8)
    k.move('sway', 14, 16, 0, 1)
    k.bar([10, 17, 0], [24, 44, -6], 1.4, S), k.ball(4, S, 25, 46, -6, [1, 1.3, 0.4])
  }],
  fish: ['From the water', 'Rivers and seas offer food and energy, but only within limits. These companies look for ways to take less or leave no trace.', (k) => {
    k.box(48, 8, 30, '#6fc0e3'), k.box(48, 1, 30, '#a9dcf0', 0, 8, 0), k.tube(1.4, 1.4, 14, S, 0, 8, 0)
    k.move('sway', 0, 30, 0, 1.6)
    k.ball(9, O, 2, 30, 0, [1.8, 1, 0.7]), k.cone(9, 12, O, -17, 24, 0, [0, 0, -Q], 4), k.ball(2, W, 12, 32, 5), k.ball(1.1, D, 12.6, 32, 6.6), k.cone(5, 8, Y, 1, 37, 0, [0, 0, 0.4], 4)
  }],
  egg: ['Inside the egg', 'Billions of male chicks have been killed after hatching because they lay no eggs. Knowing the sex inside the egg makes that unnecessary.', (k) => {
    k.tube(20, 22, 4, N), k.ring(12, 3.4, Y, 0, 7, 0, [Q, 0, 0])
    k.move('sway', 0, 6, 0, 1.2)
    k.ball(14, '#fff3d6', 0, 26, 0, [1, 1.35, 1]), k.ring(14.4, 0.9, P, 0, 26, 0, [Q, 0, 0]), k.ball(3, P, 0, 27, 13)
  }],
  bottle: ['Less packaging', 'A bottle that is refilled a hundred times beats a hundred bottles that are recycled. The trick is to make reuse the easy choice.', (k) => {
    k.tube(20, 22, 3, T), k.tube(5, 5, 6, O, 15, 3, 8), k.tube(5, 5, 6, Y, -15, 3, 9)
    k.move('bob', 0, 4, 0, 1)
    k.tube(10, 10, 28, '#a8e3f5', 0, 4, 0), k.tube(4.5, 10, 8, '#a8e3f5', 0, 32, 0), k.tube(5.5, 5.5, 6, O, 0, 40, 0), k.tube(10.3, 10.3, 11, W, 0, 11, 0)
  }],
  shop: ['Shops', 'Online or around the corner, a shop is about trust and timing. The software behind it decides what is in stock and what it costs.', (k) => {
    k.box(46, 3, 30, S), k.box(38, 24, 20, W, 0, 3, -2), k.box(16, 13, 1, B, -8, 6, 8.4), k.box(8, 16, 1, D, 10, 3, 8.4)
    k.move('sway', 0, 27, 8, 0.8)
    for (let i = 0; i < 6; i++) k.box(6.6, 2, 12, i % 2 ? W : R, -16.5 + i * 6.6, 25, 12, [0.4, 0, 0])
  }],
  parcel: ['Parcels and shipping', 'A parcel passes through ten or more hands and machines. Boxes that come back and routes that make sense save the most.', (k) => {
    k.box(46, 3, 32, S), k.box(24, 18, 20, N, -8, 3, 0), k.box(4, 18.4, 20.4, O, -8, 3, 0), k.box(16, 12, 14, N, 15, 3, 4), k.box(3, 12.4, 14.4, B, 15, 3, 4)
    k.move('bob', -8, 28, 0, 1.2)
    k.box(15, 11, 13, N, -7, 27, 0), k.box(3, 11.4, 13.4, G, -7, 27, 0)
  }],
  shirt: ['Clothes', 'Up to half of the clothes bought online go back, mostly because they do not fit. Better sizing saves parcels as well as nerves.', (k) => {
    k.tube(13, 16, 4, D), k.tube(1.6, 1.6, 42, S, 0, 4, -3)
    k.move('sway', 0, 46, 0, 0.8)
    k.box(24, 28, 7, P, 0, 14, 0), k.box(12, 9, 7, P, -16, 31, 0, [0, 0, 0.7]), k.box(12, 9, 7, P, 16, 31, 0, [0, 0, -0.7]), k.box(8, 3, 7.4, W, 0, 39.6, 0)
  }],
  dog: ['Pets', 'Germans keep about ten million dogs, and Munich loves the dachshund most of all. Good food for them is a serious business.', (k) => {
    k.box(46, 3, 28, '#7fb069'), k.tube(7, 5, 5, B, 19, 3, 9), k.tube(6, 6, 1, '#8d6b3f', 19, 7.6, 9)
    k.move('sway', 0, 3, 0, 2)
    k.tube(6, 6, 24, '#b5652b', -3, 4, 0, [0, 0, Q]), k.ball(7, '#b5652b', 12, 24, 0), k.ball(6, '#b5652b', 9, 17, 0), k.box(10, 4, 5, '#b5652b', 18, 20, 0), k.ball(2, D, 23.5, 23, 0), k.box(2, 9, 4, '#7c3f17', 10, 16, 7), k.box(2, 9, 4, '#7c3f17', 10, 16, -7), k.bar([-15, 19, 0], [-21, 28, 0], 1.3, '#b5652b')
    for (const x of [-12, 6]) for (const z of [-4, 4]) k.box(3.4, 10, 3.4, '#b5652b', x, 3, z)
  }],
  game: ['Games', 'A game is a small world with its own rules. Studios learn what fun is by watching where players smile and where they quit.', (k) => {
    k.tube(16, 18, 4, D)
    k.move('sway', 0, 26, 0, 1.2)
    k.box(34, 17, 9, V, 0, 18, 0), k.ball(9, V, -16, 22, 0, [1, 1.4, 0.8]), k.ball(9, V, 16, 22, 0, [1, 1.4, 0.8]), k.box(9, 3, 2, W, -11, 26, 5), k.box(3, 9, 2, W, -11, 23, 5), k.ball(2.4, Y, 9, 30, 5), k.ball(2.4, R, 13, 26, 5), k.ball(2.4, G, 9, 22, 5)
  }],
  headset: ['Virtual and augmented reality', 'A headset shows each eye its own picture, so flat images gain depth. Engineers use it to walk around a machine before it exists.', (k) => {
    k.tube(13, 16, 4, D), k.ball(12, '#f0c6a0', 0, 27, 0), k.tube(4, 5, 12, '#f0c6a0', 0, 4, 0), k.box(24, 12, 10, D, 0, 22, 10), k.box(21, 9, 1, B, 0, 23.5, 15.4), k.ring(12.6, 1.8, D, 0, 29, 0, [Q, 0, 0])
    k.move('bob', 18, 44, 8, 1.4)
    k.box(9, 9, 9, O, 17, 38, 6, [0.4, 0.6, 0]), k.ball(4, Y, -17, 44, 6)
  }],
  headphones: ['Sound and hearing', 'The ear is a good place for a computer: close to the brain and to a steady pulse. Sound can also carry signs of health or mood.', (k) => {
    k.tube(13, 16, 4, D), k.tube(2, 2, 34, S, 0, 4, 0)
    k.move('sway', 0, 42, 0, 1.2)
    k.ring(16, 2.6, D, 0, 27, 0, [0, 0, 0], Math.PI), k.tube(8.5, 8.5, 7, O, -16, 20, 0, [0, 0, Q]), k.tube(8.5, 8.5, 7, O, 16, 20, 0, [0, 0, Q])
  }],
  lamp: ['Light at work', 'Our inner clock runs on daylight, and most offices are far too dim for it. A lamp that follows the day can help.', (k) => {
    k.tube(13, 14, 3, D), k.bar([0, 3, 0], [-14, 26, 0], 1.6, S), k.bar([-14, 26, 0], [6, 46, 0], 1.6, S), k.ball(2.6, D, -14, 26, 0)
    k.move('beat', 10, 42, 0, 1)
    k.cone(11, 12, O, 10, 36, 0, [0, 0, 0.5]), k.ball(5, Y, 13, 37, 0)
  }],
  book: ['Learning', 'People remember what they have to recall, not what they reread. Good learning software asks the right question at the right time.', (k) => {
    k.box(38, 6, 28, B, 0, 0, 0), k.box(35, 4, 26, W, 1, 1, 1), k.box(32, 6, 24, O, -2, 7, 0), k.box(29, 4, 22, W, -1, 8, 1)
    k.move('sway', 0, 14, 0, 1)
    k.box(20, 2, 25, W, -9.4, 23, 0, [0, 0, -0.35]), k.box(20, 2, 25, W, 9.4, 23, 0, [0, 0, 0.35]), k.box(3, 5, 26, G, 0, 18, 0), k.ball(4, Y, 0, 40, 0)
  }],
  desk: ['Software', 'Most software replaces a chain of emails, forms and spreadsheets. The good kind removes steps instead of moving them to a screen.', (k) => {
    screen(k)
    ;[12, 17, 9, 20].forEach((v, i) => k.box(5, v, 1.4, [B, O, T, G][i], -14 + i * 9, 16, 3))
    k.move('bob', 22, 44, 6, 1.4)
    k.box(13, 10, 3, Y, 20, 40, 5), k.box(8, 1.6, 1, D, 20, 46, 7), k.box(8, 1.6, 1, D, 20, 43, 7)
  }],
  office: ['The office', 'Since people choose where to work, half-empty floors are common. Software now has to answer who comes in, when and why.', (k) => {
    k.box(46, 3, 32, S), k.box(30, 2.4, 15, N, -2, 18, 0), k.box(2, 15, 13, D, -14, 3, 0), k.box(2, 15, 13, D, 10, 3, 0), k.box(15, 10, 1.4, D, -5, 22, -3), k.box(4, 3, 3, D, -5, 20, -3)
    k.move('spin', 17, 3, 12, 0.6)
    k.tube(7, 7, 2, D, 17, 3, 12), k.tube(1.4, 1.4, 8, D, 17, 5, 12), k.box(12, 2.6, 12, O, 17, 13, 12), k.box(12, 14, 2.6, O, 17, 15, 18)
  }],
  chat: ['Language and conversation', 'Computers now read, write and speak well enough to take over routine talk. The open question is when people still want a person.', (k) => {
    k.tube(13, 16, 4, D)
    k.box(34, 20, 6, B, -6, 8, 0), k.cone(5, 9, B, -14, 3, 0, [Math.PI, 0, 0], 4)
    for (const x of [-15, -6, 3]) k.ball(2.6, W, x, 18, 4)
    k.move('bob', 8, 38, 4, 1.4)
    k.box(27, 15, 6, O, 9, 32, 5), k.cone(4, 7, O, 17, 27, 5, [Math.PI, 0, 0], 4), k.box(17, 2, 1, W, 9, 41, 8.4), k.box(12, 2, 1, W, 6, 37, 8.4)
  }],
  shield: ['Security', 'Most break-ins start with a person, not a machine: one wrong click or one weak password. Good security makes the safe way the easy way.', (k) => {
    k.tube(13, 16, 4, D)
    k.move('sway', 0, 26, 0, 0.9)
    k.tube(17, 17, 5, B, 0, 28, 0, [Q, 0, 0]), k.cone(17, 20, B, 0, 6, 0, [Math.PI, 0, 0], 18), k.box(11, 10, 3, Y, 0, 21, 5), k.ring(4, 1.4, Y, 0, 31, 5, [0, 0, 0], Math.PI), k.box(2, 4, 1, D, 0, 24, 7)
  }],
  coins: ['Money', 'Payments and insurance are promises kept in databases. Newer firms rebuild them so that they run in seconds and fit into other apps.', (k) => {
    k.box(44, 3, 28, S)
    ;[[-13, 6], [0, 10], [13, 4]].forEach(([x, n]) => { for (let i = 0; i < n; i++) k.tube(6.4, 6.4, 2.4, i % 2 ? Y : '#e0a92e', x, 3 + i * 2.6, 0) })
    k.move('spin', 0, 42, 0, 1.4)
    k.tube(9, 9, 2.6, Y, 0, 40.7, 0, [Q, 0, 0]), k.tube(6, 6, 3.4, '#e0a92e', 0, 40.3, 0, [Q, 0, 0])
  }],
  people: ['Work and teams', 'Skilled people are what companies here say they lack most. Tools in this group help to find them, teach them or keep them.', (k) => {
    k.box(48, 3, 30, S), body(k, B, -15, -2, 3), body(k, O, 15, -2, 3)
    k.move('bob', 0, 3, 6, 1.4)
    body(k, G, 0, 7, 3)
  }],
  hotel: ['Travel', 'A trip is dozens of bookings that have to fit together. Software here fills rooms, tours and seats that would stay empty.', (k) => {
    k.box(44, 3, 30, S), k.box(26, 38, 18, W, 0, 3, -2)
    for (let y = 8; y < 38; y += 8) for (const x of [-8, 0, 8]) k.box(5, 5, 1, (x + y) % 3 ? B : Y, x, y, 7.4)
    k.box(30, 2, 9, R, 0, 12, 10)
    k.move('sway', 20, 3, 10, 1)
    k.box(9, 13, 6, O, 18, 4, 10), k.ring(3, 0.9, D, 18, 18, 10, [0, 0, 0], Math.PI)
  }],
}

export const kitName = (id: string) => KITS[id]?.[0]
export const kitAbout = (id: string) => KITS[id]?.[1]
export const KIT_IDS = Object.keys(KITS)

export function buildKit(id: string): Kit {
  const k = new Maker()
  KITS[id][2](k)
  const merge = (list: BufferGeometry[]) => (list.length ? mergeGeometries(list) : null)
  return { still: merge(k.still), moving: merge(k.loose), pivot: k.pivot, motion: k.motion, speed: k.speed }
}
