/** Across, up and towards the side, in millimetres. */
export type Corner = readonly [number, number, number]
type Row = readonly [Corner, Corner, Corner]

/**
 * A boat is one sheet of A4, creased into a grid. This is a quarter of it, from the middle of the sheet out to a corner, and the other three
 * quarters mirror it. The columns run from the middle of the boat to the bow, and the rows are the ridge, the floor, the rim and the hem,
 * which hangs down outside. y is 0 on the water.
 */
interface Boat {
  name: string
  about: string
  /** Speed from one tap, in m/s. */
  go: number
  /** How fast the water stops it, lengthways and sideways, and how readily it swings round. */
  along: number
  across: number
  turn: number
  /** Where the grid's lines are on the flat sheet, from its middle. */
  columns: readonly [0, number, 105]
  rows: readonly [0, number, number, 148.5]
  corners: readonly [Row, Row, Row, Row]
}
export const BOATS = {
  classic: {
    name: 'Classic', about: 'The one everybody folds', go: 0.5, along: 0.7, across: 1.8, turn: 2.4,
    columns: [0, 74, 105], rows: [0, 64, 108, 148.5],
    corners: [
      [[0, 112, 0], [50, 22, 0], [60, 10, 0]],
      [[0, 9, 15], [30, 9, 10], [62, 10, 0]],
      [[0, 28, 39], [52, 38, 23], [100, 57, 0]],
      [[0, -8, 20], [28, -8, 13], [54, -8, 0]],
    ],
  },
  canoe: {
    name: 'Canoe', about: 'Glides a long way', go: 0.6, along: 0.45, across: 2.6, turn: 1.8,
    columns: [0, 60, 105], rows: [0, 50, 104, 148.5],
    corners: [
      [[0, 12, 0], [60, 12, 0], [108, 15, 0]],
      [[0, 12, 18], [58, 12, 12], [110, 16, 0]],
      [[0, 24, 28], [78, 30, 20], [146, 56, 0]],
      [[0, -8, 16], [62, -8, 10], [114, -8, 0]],
    ],
  },
  tub: {
    name: 'Tub', about: 'Short hops, and a good spin', go: 0.4, along: 1.1, across: 1.1, turn: 4,
    columns: [0, 66, 105], rows: [0, 50, 92, 148.5],
    corners: [
      [[0, 13, 0], [51, 13, 0], [57, 38, 0]],
      [[0, 13, 39], [51, 13, 39], [57, 38, 28]],
      [[0, 38, 45], [57, 38, 45], [58, 38, 0]],
      [[0, -12, 36], [48, -12, 36], [49, -12, 0]],
    ],
  },
} satisfies Record<string, Boat>
export type BoatId = keyof typeof BOATS
export const BOAT_IDS = Object.keys(BOATS) as BoatId[]
/** Half as long and half as wide as each boat, in metres. */
export const HALF = Object.fromEntries(BOAT_IDS.map(id => { const [, , rim] = BOATS[id].corners; return [id, { long: rim[2][0] / 1000, wide: rim[0][2] / 1000 }] })) as Record<BoatId, { long: number; wide: number }>
