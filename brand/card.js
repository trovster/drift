// The scene on the social card: a paper boat riding a ripple across a puddle, in the rain. y is 0 on the water. One unit is 10 cm.
import '@fontsource/outfit/latin-600.css'
import { description } from '../package.json'
import { C, Shapes, random, show, turned, wall } from './kit.js'

document.querySelector('p').textContent = description
const eye = [-1.5, 4.1, 6.9], s = new Shapes(), next = random(12), wet = { mint: '#8db8ae', brick: '#a3604f', spots: ['#b06d5b', '#955545'], cream: '#d9d5c4' }
// The playground: dark, wet tarmac with a hole where the puddle is, chalk squares, a kerb with its gutter, and the school wall.
const edge = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2, r = 1 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5) + 0.03 * Math.sin(a * 9 + 2); return [1.3 + Math.cos(a) * 5.2 * r, 0.35 + Math.sin(a) * 2.9 * r] })
const far = ([x, z], k) => { const dx = x - 1.3, dz = z - 0.35, l = Math.hypot(dx, dz); return [x + dx / l * k, z + dz / l * k] }
edge.forEach((p, i) => {
  const q = edge[(i + 1) % 40], a = far(p, 0.22), b = far(q, 0.22), c = far(p, 40), d = far(q, 40)
  s.face('#40535a', [p[0], -0.05, p[1]], [q[0], -0.05, q[1]], [b[0], 0.06, b[1]], [a[0], 0.06, a[1]]).face('#566a70', [a[0], 0.06, a[1]], [b[0], 0.06, b[1]], [d[0], 0.06, d[1]], [c[0], 0.06, c[1]])
})
for (let i = 0; i < 260; i++) { const x = next() * 34 - 14, z = next() * 14 - 5.4, r = 0.04 + next() * 0.06; if (Math.hypot((x - 1.3) / 5.7, (z - 0.35) / 3.4) > 1.12) s.face(next() < 0.5 ? '#61767c' : '#4b5e64', [x - r, 0.065, z], [x, 0.065, z + r], [x + r, 0.065, z], [x, 0.065, z - r]) }
const chalk = (x, z, w, h) => { for (const [a, b, c, d] of [[x, z, x + w, z], [x + w, z, x + w, z + h], [x + w, z + h, x, z + h], [x, z + h, x, z]]) s.bar([a, 0.066, b], [c, 0.066, d], 0.07, '#cfd9d4') }
for (const [x, z] of [[4.3, -4.45], [5.7, -4.45], [7.1, -5.1], [7.1, -3.75], [8.5, -4.45], [9.9, -5.1], [9.9, -3.75]]) chalk(x, z, 1.35, 1.3)
s.box([-30, 30, 0, 0.62, -6.6, -5.9], '#8d9a98', '#a7b3b0').box([-30, 30, 0.06, 0.09, -5.9, -5.2], '#33474f'); for (let x = -29; x < 30; x += 3.2) s.box([x, x + 0.05, 0, 0.63, -6.61, -5.89], '#76837f')
s.box([-30, 30, 0.5, 0.6, -12, -6.6], '#7f8d8b')
const w = new Shapes(); wall(w, { from: [-4, 0], to: [4, 0], rail: 0.9, high: 2.6, brick: wet.brick, spots: wet.spots, paint: wet.mint, cream: wet.cream, windows: [[1.1, 2.3, 1.25, 2.3], [5.3, 6.5, 1.25, 2.3]], glass: '#f6dc9a' })
// A drainpipe, pouring into the gutter.
s.drum([5.4, 0.9, -10.6], 0.24, 0.24, 14, C.steel, 10).box([5, 5.8, 3.4, 3.7, -10.9, -10.3], '#587f77').box([5, 5.8, 7.4, 7.7, -10.9, -10.3], '#587f77').bar([5.4, 1.2, -10.6], [5.4, 0.7, -9.4], 0.46, C.steel)
// Leaves, a lolly stick and a forgotten tennis ball.
const leaf = (x, y, z, a, k, colour) => { const p = (u, v) => [x + (u * Math.cos(a) - v * Math.sin(a)) * k, y + Math.abs(v) * 0.12, z + (u * Math.sin(a) + v * Math.cos(a)) * k]; s.face(colour, p(-0.5, 0), p(-0.1, 0.26), p(0.5, 0)).face(colour, p(-0.5, 0), p(-0.1, -0.26), p(0.5, 0)) }
leaf(5.1, 0.03, 0.9, 0.7, 0.75, '#e08a3c'); leaf(-2.6, 0.03, 1.5, 2.2, 0.7, '#d9a441'); leaf(4.3, 0.03, -1.9, 1.4, 0.6, '#c9603a'); leaf(6.9, 0.1, 3.1, 0.2, 0.8, '#d9a441'); leaf(-5.6, 0.1, 2.6, 0.9, 0.8, '#c9603a')
s.ball([2.7, 0.4, -4.1], 0.36, '#c9d64f', 2)

// The water, lighter where it shows the sky, and the rings: pale fronts with darker troughs behind them.
const water = new Shapes(), light = new Shapes(), rings = new Shapes(), rain = new Shapes()
water.face('#5f9cab', ...edge.map(([x, z]) => [x, 0, z]))
const inside = (x, z) => { const a = Math.atan2((z - 0.35) / 2.9, (x - 1.3) / 5.2), r = 1 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5) + 0.03 * Math.sin(a * 9 + 2); return Math.hypot((x - 1.3) / 5.2, (z - 0.35) / 2.9) < r * 0.985 }
const ring = (x, z, r, wide, colour, y) => { const n = 72; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, p = [[a, r], [b, r], [b, r + wide], [a, r + wide]].map(([t, q]) => [x + Math.cos(t) * q, y, z + Math.sin(t) * q]); if (p.every(v => inside(v[0], v[2]))) rings.face(colour, ...p) } }
for (const [x, z, a, b] of [[4.2, 1.6, 1.5, 0.5], [-1.5, -1.7, 1.7, 0.42], [3.7, -2, 1.3, 0.3], [0.6, 2.4, 1.5, 0.32]]) light.face('#8fc4cb', ...Array.from({ length: 14 }, (_, i) => [x + Math.cos(i / 7 * Math.PI) * a, 0.004, z + Math.sin(i / 7 * Math.PI) * b]))
const tap = [0.6, 1.75]; [[0.35, 0.09], [0.95, 0.1], [1.6, 0.11], [2.3, 0.1]].forEach(([r, wide], i) => { ring(...tap, r, wide, ['#ffffff', '#eefaf8', '#dff3f2', '#c3e4e6'][i], 0.012); ring(...tap, r - 0.16, 0.12, '#4d8898', 0.008) })
for (let i = 0; i < 15; i++) { const x = next() * 10 - 3.6, z = next() * 5.6 - 2.8; if (inside(x, z) && Math.hypot(x - 3, z) > 1.9) { ring(x, z, 0.12, 0.035, '#d3edee', 0.01); ring(x, z, 0.27, 0.03, '#a9d5da', 0.01) } }
for (let i = 0; i < 150; i++) { const x = next() * 22 - 10, y = next() * 8, z = next() * 11 - 7, l = 0.4 + next() * 0.5; rain.bar([x, y, z], [x - l * 0.12, y + l, z], 0.018, '#e9f7f7') }

/** A paper boat, 2 long: the hull, with its rim turned out, and the peak in the middle. Points up the bow and the stern. */
const boat = () => {
  const g = new Shapes(), red = '#ee6a45', dark = '#d95534', pale = '#fbf3e0'
  for (const n of [1, -1]) {
    const bow = [1.12, 0.62, 0], stern = [-1.12, 0.62, 0], k0 = [0.56, -0.08, 0], k1 = [-0.56, -0.08, 0], side = [0, 0.3, 0.44 * n], low = [0, -0.08, 0.2 * n]
    g.face(red, bow, side, low, k0).face(dark, stern, side, low, k1).face(pale, bow, [0.02, 0.32, 0.4 * n], [0.42, 0.24, 0]).face(pale, stern, [-0.02, 0.32, 0.4 * n], [-0.42, 0.24, 0])
    // The rim: a pale strip of the back of the paper.
    g.face(pale, bow, side, [0, 0.17, 0.42 * n], [0.93, 0.44, 0.03 * n]).face('#efe3cc', stern, side, [0, 0.17, 0.42 * n], [-0.93, 0.44, 0.03 * n])
    g.face(red, [0, 1.28, 0], [0.55, 0.3, 0.05 * n], [0, 0.26, 0.2 * n]).face(dark, [0, 1.28, 0], [-0.55, 0.3, 0.05 * n], [0, 0.26, 0.2 * n])
  }
  return g
}
const place = [3.05, 0.05, 0.1], mirror = turned(boat().mesh({ shadow: false, transparent: true, opacity: 0.3 }), [place[0], -0.02, place[2]], 0, -0.2, -0.05, 1.42); mirror.scale.y *= -1; mirror.renderOrder = 1; mirror.material.depthTest = false
const school = turned(w.mesh(), [0, 0.6, -11.4], 0, 0, 0, 5.2)

show({
  add: [s.mesh(), water.mesh({ shadow: true }), light.mesh({ lit: false, transparent: true, opacity: 0.55 }), mirror, rings.mesh({ lit: false, transparent: true, opacity: 0.85 }), turned(boat().mesh(), place, 0.04, -0.2, 0.05, 1.42), school, rain.mesh({ lit: false, transparent: true, opacity: 0.42, depthWrite: false })],
  eye, look: [0.15, 0.55, -0.6], fov: 40, sky: '#a9c3c6', sun: { from: [-7, 15, 6], at: [1, 0, 0], colour: '#fff1d6', power: 1.7, wide: 13 }, air: ['#dcecef', '#7f8f90', 2.1],
})
