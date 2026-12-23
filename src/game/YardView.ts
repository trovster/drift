import { CylinderGeometry, DoubleSide, Fog, Group, IcosahedronGeometry, TorusGeometry } from 'three'
import { mulberry32 } from '../sim/Noise.ts'
import { PUDDLE, out, wobble } from '../sim/Puddle.ts'
import { C, SKY, Shapes, low } from './Shapes.ts'
import type { Vec } from './Shapes.ts'

/** The school wall, as z, and where it stops. */
const WALL = -5
const LEFT = -8
const RIGHT = 4.9
/** The netball post, as x and z. */
const POST = [-3.1, -2.7] as const
/** Strokes for the hopscotch, on a grid 2 wide and 4 high. */
const DIGITS: [number, number][][] = [
  [[0.3, 0.7], [1, 0], [1, 4]], [[0, 0], [2, 0], [2, 2], [0, 2], [0, 4], [2, 4]], [[0, 0], [2, 0], [2, 4], [0, 4], [2, 4], [2, 2], [0.5, 2]], [[0, 0], [0, 2], [2, 2], [2, 0], [2, 4]],
  [[2, 0], [0, 0], [0, 2], [2, 2], [2, 4], [0, 4]], [[2, 0], [0, 0], [0, 4], [2, 4], [2, 2], [0, 2]], [[0, 0], [2, 0], [0.7, 4]], [[0, 0], [2, 0], [2, 4], [0, 4], [0, 0], [0, 2], [2, 2]],
]

/** Tarmac, painted lines and what's around them. The camera never turns, so nothing is built behind it. */
function ground(s: Shapes) {
  const random = mulberry32(12)
  const flat = (colour: string, y: number, ...p: [number, number][]) => s.face(colour, ...p.map(([x, z]): Vec => [x, y, z]))
  /** A stripe of paint from one place to another. */
  const stripe = (a: readonly [number, number], b: readonly [number, number], wide = 0.045, colour = C.paint) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l * wide / 2, nz = dx / l * wide / 2
    flat(colour, 0.0015, [a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz])
  }
  flat(C.tarmac, 0, [-30, 8], [30, 8], [30, -30], [-30, -30])
  // Darker where it's wettest, round the puddle.
  const edge = (i: number, k: number): [number, number] => { const a = i / 72 * Math.PI * 2, r = wobble(a) * k + 0.012 * Math.sin(a * 17); return [Math.cos(a) * r * PUDDLE.x, Math.sin(a) * r * PUDDLE.z] }
  for (let i = 0; i < 72; i++) flat(C.wet, 0.0005, [0, 0], edge(i + 1, 1.075), edge(i, 1.075))
  for (let i = 0; i < 620; i++) {
    const x = random() * 15 - 7.5, z = random() * 7.6 - 4.3, r = 0.008 + random() * 0.018
    if (out(x, z) > 1.1) flat(C.tarmacs[i % 2]!, 0.0008, [x - r, z], [x, z + r], [x + r, z], [x, z - r])
  }
  // Small puddles, too shallow to sail on.
  for (const [x, z, a, b] of [[3.6, -2.2, 0.5, 0.17], [-3.9, 0.2, 0.55, 0.22], [-1.1, -3.8, 0.7, 0.14], [3.5, 1.1, 0.35, 0.14]] as const)
    for (const [k, y, colour] of [[1.12, 0.0006, C.wet], [1, 0.001, '#86b3ba']] as const) flat(colour, y, ...Array.from({ length: 18 }, (_, i): [number, number] => { const t = -i / 9 * Math.PI, r = k * (1 + 0.1 * Math.sin(t * 3 + x)); return [x + Math.cos(t) * a * r, z + Math.sin(t) * b * r] }))

  // Hopscotch, behind the puddle: ones, then twos.
  let square = 0
  const hop = (x: number, z: number) => {
    const w = 0.38, l = x - w / 2, r = x + w / 2, near = z + w / 2, far = z - w / 2, digit = DIGITS[square++]!
    stripe([l, near], [r, near]); stripe([r, near], [r, far]); stripe([r, far], [l, far]); stripe([l, far], [l, near])
    for (let i = 0; i + 1 < digit.length; i++) stripe([x + (digit[i]![0] - 1) * 0.045, z + (digit[i]![1] - 2) * 0.05], [x + (digit[i + 1]![0] - 1) * 0.045, z + (digit[i + 1]![1] - 2) * 0.05], 0.03)
  }
  for (const [x, z] of [[0.35, -2.4], [0.73, -2.4], [1.11, -2.59], [1.11, -2.21], [1.49, -2.4], [1.87, -2.59], [1.87, -2.21], [2.25, -2.4]] as const) hop(x, z)
  // The edge of the netball circle, which runs through the puddle, and an old yellow line.
  const arc = (i: number): [number, number] => { const a = -0.15 + i / 40 * 2.6; return [POST[0] + Math.cos(a) * 3.2, POST[1] + Math.sin(a) * 3.2] }
  for (let i = 0; i < 40; i++) stripe(arc(i), arc(i + 1.02), 0.055)
  stripe([-7, -3.55], [7, -3.2], 0.05, C.yellow); stripe([4.35, -3.27], [5.1, 3], 0.05, C.yellow)

  // Leaves, on the ground only. In the water they'd be in the way.
  const colours = ['#e08a3c', '#d9a441', '#c9603a']
  for (const [x, z, a, k] of [[-2.7, 0.9, 0.7, 0.1], [2.75, 0.35, 2.2, 0.09], [-0.2, -2.9, 1.2, 0.09], [-1.7, -1.75, 2.9, 0.08], [1.9, 1.75, 0.2, 0.1], [-0.6, 1.75, 1.9, 0.1], [2.3, -4.05, 0.4, 0.1], [-2.6, -1.4, 0.3, 0.08], [3.1, -1.3, 2, 0.1]] as const) {
    const p = (u: number, w: number): Vec => [x + (u * Math.cos(a) - w * Math.sin(a)) * k, 0.003 + Math.abs(w) * 0.03, z + (u * Math.sin(a) + w * Math.cos(a)) * k], colour = colours[Math.floor(random() * 3)]!
    s.face(colour, p(-0.6, 0), p(-0.1, 0.3), p(0.6, 0)).face(colour, p(-0.6, 0), p(0.6, 0), p(-0.1, -0.3))
  }
  // Lost at break.
  s.add(new IcosahedronGeometry(0.034, 2).translate(-0.75, 0.034, -1.85), C.ball).add(new IcosahedronGeometry(0.11, 2).translate(3.3, 0.11, -3.6), C.red)
}

function school(s: Shapes) {
  const random = mulberry32(8), face = WALL, high = 3.7
  // A raised path along the wall, with a kerb.
  s.box([LEFT, RIGHT, 0, 0.11, face, -4.32], C.path).box([LEFT, RIGHT + 0.12, 0, 0.115, -4.34, -4.2], C.kerbSide, C.kerb)
  for (let x = LEFT + 0.4; x < RIGHT; x += 0.91) s.box([x, x + 0.012, 0, 0.117, -4.345, -4.196], '#76837f')
  s.box([LEFT, RIGHT, 0, high, face - 0.3, face], C.brick)
  for (let i = 0; i < 520; i++) {
    const row = Math.floor(random() * 34), x = LEFT + Math.floor(random() * (RIGHT - LEFT - 0.3) / 0.225) * 0.225 + (row % 2) * 0.11, y = 0.11 + row * 0.075
    s.face(C.bricks[i % 2]!, [x, y, face + 0.004], [x + 0.215, y, face + 0.004], [x + 0.215, y + 0.065, face + 0.004], [x, y + 0.065, face + 0.004])
  }
  // Two courses of cream, a gutter and the edge of the roof.
  s.box([LEFT, RIGHT, 0.98, 1.06, face, face + 0.035], C.cream).box([LEFT, RIGHT, 2.72, 2.8, face, face + 0.035], C.cream)
  s.box([LEFT, RIGHT + 0.1, high, high + 0.12, face - 0.3, face + 0.14], C.steel).box([LEFT, RIGHT + 0.1, high + 0.12, high + 0.7, face - 1.6, face], C.slate)
  // Windows, with the lights on.
  for (const [a, b] of [[-7.2, -5.5], [-4.9, -3.2], [-2.6, -1.35], [2.75, 4.35]] as const) {
    const f = face + 0.02
    s.face(C.glass, [a, 1.2, f], [b, 1.2, f], [b, 2.6, f], [a, 2.6, f])
    s.face(C.glow, [a + 0.05, 1.2, f + 0.002], [a + (b - a) * 0.36, 1.2, f + 0.002], [a + (b - a) * 0.62, 2.6, f + 0.002], [a + (b - a) * 0.3, 2.6, f + 0.002])
    for (const x of [a, (a + b) / 2, b]) s.box([x - 0.035, x + 0.035, 1.2, 2.6, face, face + 0.06], C.cream)
    for (const y of [2.14, 2.6]) s.box([a - 0.035, b + 0.035, y - 0.035, y + 0.035, face, face + 0.06], C.cream)
    s.box([a - 0.09, b + 0.09, 1.13, 1.2, face, face + 0.12], C.cream)
  }
  // Something on the windowsills, and paper stars stuck to the glass.
  for (const [x, colour] of [[-4.5, C.red], [-4.25, C.steel], [3.2, C.yellow], [3.95, C.red], [-1.7, C.leaf]] as const) s.box([x, x + 0.13, 1.2, 1.36, face + 0.021, face + 0.03], colour)
  for (const [x, y, colour] of [[-2.25, 2.35, '#e4573f'], [-1.95, 2.42, '#58a9dd'], [-3.7, 2.4, '#5fb87d'], [3.1, 2.36, '#ee8fae'], [3.42, 2.42, '#f39a3b']] as const)
    s.face(colour, [x - 0.07, y - 0.05, face + 0.03], [x + 0.07, y - 0.05, face + 0.03], [x, y + 0.08, face + 0.03])
  // Double doors in the school's green, with a step.
  s.box([0.95, 2.25, 0.11, 2.38, face, face + 0.05], C.cream).box([0.9, 2.3, 0.11, 0.19, face, face + 0.34], C.kerbSide, C.kerb)
  for (const [a, b, handle] of [[1.03, 1.58, 1.5], [1.62, 2.17, 1.7]] as const) {
    s.box([a, b, 0.19, 2.3, face + 0.05, face + 0.07], C.steel).box([a + 0.1, b - 0.1, 1.2, 2.05, face + 0.07, face + 0.075], C.glass).box([a + 0.06, b - 0.06, 0.26, 0.5, face + 0.07, face + 0.075], C.steelDark)
    s.box([handle - 0.015, handle + 0.015, 0.95, 1.15, face + 0.07, face + 0.11], C.cream)
  }
  // The drainpipe.
  s.drum([-0.45, 0.24, face + 0.1], 0.055, 0.055, high - 0.24, C.steel, 10).bar([-0.45, 0.27, face + 0.1], [-0.45, 0.15, face + 0.3], 0.1, C.steel)
  for (const y of [0.75, 1.75, 2.95]) s.box([-0.54, -0.36, y, y + 0.06, face, face + 0.16], C.steelDark)
  // A bench under the window.
  for (const x of [-4.35, -3.55, -2.75]) s.box([x, x + 0.05, 0.11, 0.53, -4.86, -4.46], C.slate).box([x, x + 0.05, 0.53, 0.95, -4.9, -4.85], C.slate)
  for (const z of [-4.86, -4.72, -4.58]) s.box([-4.5, -2.55, 0.53, 0.57, z, z + 0.11], C.wood, C.woodLight)
  for (const y of [0.66, 0.82]) s.box([-4.5, -2.55, y, y + 0.11, -4.85, -4.82], C.woodLight)
}
function beyond(s: Shapes) {
  const { cos, sin, PI } = Math
  // The netball post, by its circle.
  const [px, pz] = POST
  s.drum([px, 0, pz], 0.26, 0.24, 0.05, C.slate, 14).drum([px, 0.05, pz], 0.032, 0.026, 3.02, C.cream, 10).drum([px, 0.3, pz], 0.05, 0.05, 1.35, C.steel, 10)
  s.add(new TorusGeometry(0.19, 0.012, 5, 18).rotateX(PI / 2).translate(px, 3.05, pz + 0.25), C.red)
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; s.bar([px + cos(a) * 0.19, 3.05, pz + 0.25 + sin(a) * 0.19], [px + cos(a + 0.4) * 0.11, 2.72, pz + 0.25 + sin(a + 0.4) * 0.11], 0.008, C.cream) }
  // Railings from the end of the school, a hedge and trees, and a few roofs in the mist.
  for (let x = RIGHT + 0.15; x < 15; x += 0.13) s.box([x, x + 0.02, 0.05, 1.32, -4.42, -4.4], C.steelDark)
  for (const y of [0.14, 1.2]) s.box([RIGHT, 15, y, y + 0.04, -4.43, -4.39], C.steel)
  for (let x = RIGHT + 0.12; x < 15; x += 2.08) s.box([x, x + 0.07, 0, 1.45, -4.45, -4.38], C.steel)
  s.box([RIGHT, 18, 0, 0.75, -6.6, -5.6], C.leafDark, C.leaf)
  for (const [x, z, k] of [[6.7, -7.2, 1], [9.6, -8.4, 1.25], [13.5, -7.6, 1.1]] as const) {
    s.add(new CylinderGeometry(0.1 * k, 0.16 * k, 1.9 * k, 7).translate(x, 0.95 * k, z), C.woodDark)
    for (const [dx, y, dz, r] of [[0, 2.7, 0, 1.05], [0.75, 2.2, 0.2, 0.75], [-0.75, 2.3, 0.1, 0.8]] as const) s.add(new IcosahedronGeometry(r * k, 1).translate(x + dx * k, y * k, z + dz * k), dx ? C.leafDark : C.leaf)
  }
  for (const [x, w, h] of [[7, 4, 2.7], [12, 5, 2.5], [18, 5, 2.8]] as const) {
    s.box([x, x + w, 0, h, -17, -14], '#8f8178')
    s.face('#5c6d74', [x - 0.2, h, -13.8], [x + w + 0.2, h, -13.8], [x + w - 0.5, h + 1.5, -15.5], [x + 0.5, h + 1.5, -15.5])
    for (let i = 0.6; i < w - 0.6; i += 1.3) s.face(C.glass, [x + i, 1.4, -13.98], [x + i + 0.6, 1.4, -13.98], [x + i + 0.6, 2.1, -13.98], [x + i, 2.1, -13.98])
  }
}

/** The playground, as one mesh. */
export class YardView {
  readonly root = new Group()
  readonly fog = new Fog(SKY, 7, 26)
  constructor() {
    const s = new Shapes()
    ground(s); school(s); beyond(s)
    this.root.add(s.mesh(low({ side: DoubleSide })))
  }
}
