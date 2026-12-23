import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, Matrix4, Mesh, MeshLambertMaterial, Vector3 } from 'three'
import type { Material } from 'three'

export type Vec = readonly [number, number, number]
/** From and to, along x, y and z. */
export type Box = readonly [number, number, number, number, number, number]

/** Whoosh's school, in the rain. */
export const C = {
  tarmac: '#566a70', tarmacs: ['#5e7278', '#4f6269'], wet: '#43565d', kerb: '#a7b3b0', kerbSide: '#8d9a98', path: '#7f8d8b', brick: '#a3604f', bricks: ['#b06d5b', '#955545'], cream: '#d9d5c4', glass: '#f6dc9a', glow: '#ffeab8',
  steel: '#6f9d93', steelDark: '#587f77', wood: '#b57b46', woodLight: '#c98d54', woodDark: '#94602f', paint: '#cfd9d4', yellow: '#d8b75c', slate: '#33454d', dark: '#24333a', leaf: '#4f8a63', leafDark: '#437a58', red: '#d4553f', ball: '#c9d64f',
}
export const SKY = '#a9c3c6'

/** Collects flat-coloured shapes into one mesh. */
export class Shapes {
  private at: number[] = []
  private paint: number[] = []
  private colour = new Color()
  /** A triangle or a four-sided face, anticlockwise from the front. */
  face(colour: string, ...p: Vec[]) {
    this.colour.set(colour)
    for (let i = 1; i + 1 < p.length; i++) for (const v of [p[0]!, p[i]!, p[i + 1]!]) { this.at.push(...v); this.paint.push(this.colour.r, this.colour.g, this.colour.b) }
    return this
  }
  box([a, b, c, d, e, f]: Box, colour: string, top = colour) {
    return this.face(colour, [b, c, f], [b, c, e], [b, d, e], [b, d, f]).face(colour, [a, c, e], [a, c, f], [a, d, f], [a, d, e])
      .face(top, [a, d, f], [b, d, f], [b, d, e], [a, d, e]).face(colour, [a, c, e], [b, c, e], [b, c, f], [a, c, f])
      .face(colour, [a, c, f], [b, c, f], [b, d, f], [a, d, f]).face(colour, [b, c, e], [a, c, e], [a, d, e], [b, d, e])
  }
  /** A straight bar between two points. */
  bar(from: Vec, to: Vec, thick: number, colour: string) {
    const a = new Vector3(...from), b = new Vector3(...to), along = b.clone().sub(a), length = along.length()
    const box = new BoxGeometry(thick, thick, length)
    box.applyMatrix4(new Matrix4().lookAt(b, a, Math.abs(along.y) > length * 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).setPosition(a.add(b).multiplyScalar(0.5)))
    return this.add(box, colour)
  }
  add(shape: BufferGeometry, colour: string) {
    const geometry = shape.index ? shape.toNonIndexed() : shape, position = geometry.attributes.position!
    this.colour.set(colour)
    for (let i = 0; i < position.count; i++) { this.at.push(position.getX(i), position.getY(i), position.getZ(i)); this.paint.push(this.colour.r, this.colour.g, this.colour.b) }
    shape.dispose(); geometry.dispose()
    return this
  }
  /** An upright cylinder or cone. */
  drum([x, y, z]: Vec, low: number, top: number, high: number, colour: string, sides = 12) { return this.add(new CylinderGeometry(top, low, high, sides).translate(x, y + high / 2, z), colour) }
  ball([x, y, z]: Vec, r: number, colour: string) { return this.add(new IcosahedronGeometry(r, 1).translate(x, y, z), colour) }
  mesh(material: Material) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.paint), 3))
    g.computeVertexNormals()
    return new Mesh(g, material)
  }
}
export const low = (options = {}) => new MeshLambertMaterial({ vertexColors: true, flatShading: true, ...options })
