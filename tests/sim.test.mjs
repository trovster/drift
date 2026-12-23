import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ Afloat, STEP, TOP }, { BOATS, BOAT_IDS }, { EDGE, out }, { mulberry32 }] } = await modules(['sim/Afloat', 'sim/Boats', 'sim/Puddle', 'sim/Noise'])
after(() => server.close())
const run = (boat, seconds) => { for (let t = 0; t < seconds; t += STEP) boat.step(); return boat }
const glide = id => { const b = new Afloat(id); b.tap({ x: -0.05, z: 0 }); return run(b, 4) }
const spin = id => { const b = new Afloat(id); b.tap({ x: 0, z: -0.03 }); return run(b, 4).heading }

describe('a tap', () => {
  for (const id of BOAT_IDS) test(`${id} goes away from the finger, or forwards from its middle`, () => {
    for (let a = 0; a < 6.2; a += 0.7) {
      const b = new Afloat(id, { heading: 1 }), from = { x: Math.cos(a) * 0.04, z: Math.sin(a) * 0.04 }
      b.tap(from); run(b, 0.6)
      assert.ok(b.x * from.x + b.z * from.z < -0.0005, `from ${a.toFixed(1)}`)
    }
    for (const from of [undefined, { x: 0, z: 0 }]) { const b = new Afloat(id, { heading: 2 }); b.tap(from); run(b, 0.6); assert.ok(b.x * Math.cos(2) + b.z * Math.sin(2) > 0.1) }
  })
  test('the boat swings round to face the way it goes', () => { for (const id of BOAT_IDS) assert.ok(spin(id) > 0.9 && spin(id) < 2, `${id} ${spin(id)}`) })
  test('tapping quickly goes no faster than the top speed', () => {
    for (const id of BOAT_IDS) { const b = new Afloat(id); for (let i = 0; i < 40; i++) { b.tap({ x: -1, z: 0 }); assert.ok(b.speed <= TOP + 1e-9); b.step() } }
  })
  test('it leans, and settles again', () => {
    const b = new Afloat('classic'); b.tap({ x: 0, z: 0.1 }); let most = 0
    for (let i = 0; i < 60; i++) { b.step(); most = Math.max(most, Math.abs(b.leanZ)) }
    assert.ok(most > 0.08 && most < 0.3, `${most}`); assert.ok(Math.abs(run(b, 5).leanZ) < 0.005)
  })
})
test('the Canoe glides furthest, and the Tub turns most', () => {
  const [classic, canoe, tub] = ['classic', 'canoe', 'tub'].map(id => glide(id).x)
  assert.ok(canoe > classic * 1.3 && classic > tub * 1.3, `${classic} ${canoe} ${tub}`)
  assert.ok(spin('tub') > spin('classic') && spin('classic') > spin('canoe'))
})
describe('thirty minutes in the puddle', () => {
  for (const id of BOAT_IDS) for (const [how, every] of [['left alone', 0], ['tapped now and then', 1.5], ['tapped ten times a second', 0.1], ['pushed at the edge without a break', -1]]) test(`${id}, ${how}`, () => {
    const b = new Afloat(id), random = mulberry32(3), seen = new Set()
    let next = 1, still = 0, far = 0
    for (let t = 0; t < 1800; t += STEP) {
      if (every > 0 && t >= next) { const a = random() * 7; b.tap({ x: Math.cos(a), z: Math.sin(a) }); next = t + every * (0.5 + random()) }
      if (every < 0 && t >= next) { b.tap({ x: -b.x || -1, z: -b.z }); next = t + 0.2 }
      b.step()
      far = Math.max(far, out(b.x, b.z)); still = b.speed < 0.003 ? still + STEP : 0
      seen.add(`${Math.round(b.x / 0.5)},${Math.round(b.z / 0.5)}`)
      assert.ok(still < 10, `stuck at ${t.toFixed(0)} s`)
    }
    assert.ok(far < EDGE + 0.02, `${far}`); if (every >= 0) assert.ok(seen.size > 8, `only ${seen.size} places`)
  })
})
describe('the paper', () => {
  for (const id of BOAT_IDS) test(`${id} is closed where the quarters meet, and its sides reach the water`, () => {
    const { corners: [ridge, floor, rim, hem], columns, rows } = BOATS[id]
    for (const c of ridge) assert.equal(c[2], 0)
    for (const [first] of [ridge, floor, rim, hem]) assert.equal(first[0], 0)
    assert.ok(hem.every(c => c[1] < 0) && rim.every(c => c[1] > 20))
    // Even when it rocks as far as a tap makes it, the floor stays dry. Otherwise you can see the puddle through it.
    const b = new Afloat(id, { heading: 0.5 })
    let lean = 0
    b.tap({ x: -1, z: 0.5 }); for (let i = 0; i < 60; i++) { b.step(); lean = Math.max(lean, Math.hypot(b.leanX, b.leanZ)) }
    for (const [x, y, z] of [ridge[1], ...floor.slice(0, 2)]) assert.ok(y > Math.hypot(x, z) * Math.sin(lean), `${y} mm at ${x}, leaning ${lean.toFixed(2)}`)
    for (const list of [columns, rows]) assert.deepEqual([...list].sort((a, b) => a - b), list)
  })
})
