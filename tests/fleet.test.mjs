import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ Fleet, MOST, gap }, { STEP, TOP }, { BOAT_IDS }, { EDGE, out }, { mulberry32 }] } = await modules(['sim/Fleet', 'sim/Afloat', 'sim/Boats', 'sim/Puddle', 'sim/Noise'])
after(() => server.close())
const run = (fleet, seconds, sheet) => { for (let t = 0; t < seconds; t += STEP) fleet.step(sheet) }

test('there are never more than three, and the one left alone longest makes room', () => {
  const fleet = new Fleet(), [a, b, c] = BOAT_IDS.map((id, i) => fleet.add(id, { x: i - 1 }))
  assert.equal(MOST, 3); fleet.touch(a)
  assert.equal(fleet.room(), b); assert.deepEqual(fleet.boats, [a, c])
  assert.equal(fleet.room(), undefined)
})
describe('boats that meet', () => {
  for (const one of BOAT_IDS) for (const two of BOAT_IDS) test(`${one} pushes ${two} along and never goes through it`, () => {
    for (const heading of [0, 0.8, 1.57]) {
      const fleet = new Fleet(), a = fleet.add(one, { x: -0.4, z: 0.01 }), b = fleet.add(two, { heading })
      let bumps = 0
      for (let i = 0; i < 180; i++) { if (i % 20 === 0) a.tap({ x: -1, z: 0 }); fleet.step(); bumps += fleet.read().length; assert.ok(gap(a, b).apart > -0.012, `${gap(a, b).apart} after ${i}`) }
      assert.ok(bumps > 0); assert.ok(Math.hypot(b.x, b.z) > 0.1, 'it moved'); assert.ok(a.speed <= TOP * 1.01 && b.speed <= TOP * 1.01)
    }
  })
  for (const every of [0, 0.7, 0.1]) test(`three of them for half an hour, ${every ? `tapped every ${every} s` : 'left alone'}`, () => {
    const fleet = new Fleet(), random = mulberry32(9)
    BOAT_IDS.forEach((id, i) => fleet.add(id, { x: (i - 1) * 0.5 }))
    const still = [0, 0, 0]
    let next = 1
    for (let t = 0; t < 1800; t += STEP) {
      if (every && t >= next) { const a = random() * 7; fleet.boats[Math.floor(random() * 3)].tap({ x: Math.cos(a), z: Math.sin(a) }); next = t + every }
      fleet.step(); fleet.read()
      fleet.boats.forEach((b, i) => { assert.ok(out(b.x, b.z) < EDGE + 0.001 && Number.isFinite(b.heading)); still[i] = b.speed < 0.002 ? still[i] + STEP : 0; assert.ok(still[i] < 20, `${b.id} stuck at ${t.toFixed(0)} s`) })
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) assert.ok(gap(fleet.boats[i], fleet.boats[j]).apart > -0.02, `overlapping at ${t.toFixed(1)} s`)
    }
  })
})
test('a new sheet lies where there is room, and boats are out of its way before it has folded', () => {
  for (let seed = 1; seed < 60; seed++) {
    const random = mulberry32(seed), fleet = new Fleet()
    for (const id of BOAT_IDS) fleet.add(id, { x: (random() - 0.5) * 2.6, z: (random() - 0.5) * 1.6 })
    run(fleet, 0.2)
    const spot = fleet.spot(); run(fleet, 2.7, spot)
    for (const b of fleet.boats) assert.ok(Math.hypot(b.x - spot.x, b.z - spot.z) > 0.25, `${b.id} is on the sheet, seed ${seed}`)
  }
  assert.deepEqual(new Fleet().spot(), { x: 0, z: 0.1 })
  const fleet = new Fleet(); fleet.add('classic', { x: 0, z: 0.1 }); const { x, z } = fleet.spot()
  assert.ok(Math.hypot(x, z - 0.1) < 0.65 && z > 0.3, 'close enough to see the last boat behind it')
})
