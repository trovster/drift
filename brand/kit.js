// What the social card's scene is made with, in Whoosh's and Crumple Zone's colours. The same file is in Flick, Lantern, Drift and Paper Zoo.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, HemisphereLight, IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, NoToneMapping,
  PCFShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer,
} from 'three'

export const C = {
  boards: ['#d9a15c', '#d49a54', '#dda765', '#cf944f'], mint: '#a9d8c4', mintDark: '#8fc5b0', brick: '#c96f55', brickDark: '#b9614a', cream: '#f3ead2', wood: '#b57b46', woodLight: '#c98d54', woodDark: '#94602f',
  steel: '#6f9d93', white: '#fbf7ea', orange: '#ef7f3f', blue: '#3f8fc4', red: '#d4553f', slate: '#33454d', dark: '#24333a', yellow: '#f2c14b', leaf: '#4f9a63',
}
/** The same numbers every time, so the card comes out the same. */
export const random = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

/** Collects flat-coloured shapes into one mesh. */
export class Shapes {
  at = []; paint = []; colour = new Color()
  /** A flat piece with three or more corners. Both sides show. */
  face(colour, ...p) {
    this.colour.set(colour)
    for (let i = 1; i + 1 < p.length; i++) for (const v of [p[0], p[i], p[i + 1]]) { this.at.push(...v); this.paint.push(this.colour.r, this.colour.g, this.colour.b) }
    return this
  }
  add(shape, colour) {
    const g = shape.index ? shape.toNonIndexed() : shape, p = g.attributes.position
    this.colour.set(colour)
    for (let i = 0; i < p.count; i++) { this.at.push(p.getX(i), p.getY(i), p.getZ(i)); this.paint.push(this.colour.r, this.colour.g, this.colour.b) }
    return this
  }
  box([a, b, c, d, e, f], colour, top) {
    this.add(new BoxGeometry(b - a, d - c, f - e).translate((a + b) / 2, (c + d) / 2, (e + f) / 2), colour)
    return top ? this.face(top, [a, d + 1e-4, f], [b, d + 1e-4, f], [b, d + 1e-4, e], [a, d + 1e-4, e]) : this
  }
  /** A straight bar between two points. */
  bar(from, to, thick, colour) {
    const a = new Vector3(...from), b = new Vector3(...to), along = b.clone().sub(a), length = along.length()
    return this.add(new BoxGeometry(thick, thick, length).applyMatrix4(new Matrix4().lookAt(b, a, Math.abs(along.y) > length * 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).setPosition(a.add(b).multiplyScalar(0.5))), colour)
  }
  drum([x, y, z], low, top, high, colour, sides = 14) { return this.add(new CylinderGeometry(top, low, high, sides).translate(x, y + high / 2, z), colour) }
  ball([x, y, z], r, colour, detail = 1) { return this.add(new IcosahedronGeometry(r, detail).translate(x, y, z), colour) }
  /** `lit: false` glows in its own colours. */
  mesh({ lit = true, shadow = true, ...options } = {}) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.paint), 3)); g.computeVertexNormals()
    const mesh = new Mesh(g, new (lit ? MeshLambertMaterial : MeshBasicMaterial)({ vertexColors: true, side: DoubleSide, ...options }))
    mesh.castShadow = mesh.receiveShadow = lit && shadow
    return mesh
  }
}

/** Waist-high brick, a cream rail and painted wall above, along a line on the floor, which runs from left to right as you face it. */
export function wall(s, { from, to, floor = 0, rail = 0.9, high = 3.4, brick = C.brick, spots = ['#d4806a', '#bd644c'], paint = C.mint, cream = C.cream, windows = [], glass = '#dcf5ee', seed = 8 }) {
  const a = new Vector3(from[0], 0, from[1]), b = new Vector3(to[0], 0, to[1]), along = b.clone().sub(a), long = along.length(), n = along.normalize().clone().cross(new Vector3(0, 1, 0)), next = random(seed)
  const at = (u, y, out = 0) => [a.x + along.x * u + n.x * out, floor + y, a.z + along.z * u + n.z * out], slab = (u0, u1, y0, y1, out, colour) => s.face(colour, at(u0, y0, out), at(u1, y0, out), at(u1, y1, out), at(u0, y1, out))
  slab(0, long, 0, rail, 0, brick); slab(0, long, rail + 0.07, high, 0, paint); slab(0, long, rail, rail + 0.07, 0.03, cream); s.face(cream, at(0, rail + 0.07, 0), at(long, rail + 0.07, 0), at(long, rail + 0.07, 0.03), at(0, rail + 0.07, 0.03))
  for (let i = 0; i < long * 14; i++) { const u = Math.floor(next() * (long / 0.24 - 1)) * 0.24, y = Math.floor(next() * (rail / 0.086)) * 0.086 + 0.01; if (y + 0.07 < rail) slab(u, u + 0.22, y, y + 0.072, 0.006, spots[next() < 0.5 ? 0 : 1]) }
  for (const [u0, u1, y0, y1] of windows) {
    slab(u0, u1, y0, y1, 0.012, glass)
    for (const [p, q, r, t] of [[u0 - 0.05, u1 + 0.05, y0 - 0.06, y0], [u0 - 0.05, u1 + 0.05, y1, y1 + 0.05], [u0 - 0.05, u0, y0, y1], [u1, u1 + 0.05, y0, y1], [u0 + (u1 - u0) * 0.36, u0 + (u1 - u0) * 0.36 + 0.04, y0, y1], [u0, u1, y0 + (y1 - y0) * 0.7, y0 + (y1 - y0) * 0.7 + 0.04]]) slab(p, q, r, t, 0.03, cream)
  }
}
/** The white line that a throw or a hop leaves behind it, always the same width on screen. */
export function trail(points, eye, wide = 0.0026, opacity = 0.9) {
  const e = new Vector3(...eye), p = points.map(v => new Vector3(...v)), s = new Shapes(), edge = p.map((v, i) => {
    const along = p[Math.min(i + 1, p.length - 1)].clone().sub(p[Math.max(i - 1, 0)]), side = e.clone().sub(v).cross(along).normalize().multiplyScalar(e.distanceTo(v) * wide * Math.min(1, i / 8))
    return [v.clone().add(side).toArray(), v.clone().sub(side).toArray()]
  })
  for (let i = 0; i + 1 < edge.length; i++) s.face('#ffffff', edge[i][0], edge[i][1], edge[i + 1][1], edge[i + 1][0])
  return s.mesh({ lit: false, transparent: true, opacity, depthWrite: false })
}
/** A shaft of light: a slab of air between a window and the floor. */
export const shaft = (colour, opacity, ...sheets) => { const s = new Shapes(); for (const p of sheets) s.face(colour, ...p); return s.mesh({ lit: false, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }) }
export const turned = (mesh, at, x = 0, y = 0, z = 0, k = 1) => { mesh.position.set(...at); mesh.rotation.set(x, y, z, 'YXZ'); mesh.scale.setScalar(k); return mesh }
export { Quaternion, Vector3 }

/** Draws the scene once, at twice the size for smooth edges, and says when it's ready. */
export async function show({ add, eye, look, fov = 40, sky, sun: { from, at = [0, 0, 0], colour = '#ffe2a8', power = 2.75, wide = 3 }, air: [above = '#eef9f4', below = '#d8a878', soft = 2.05] = [], extra = [] }) {
  const scene = new Scene(), camera = new PerspectiveCamera(fov, 1200 / 630, 0.02, 80), light = new DirectionalLight(colour, power), renderer = new WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true })
  renderer.toneMapping = NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.setPixelRatio(2); renderer.setSize(1200, 630, false); renderer.setClearColor(sky)
  light.position.set(...from); light.target.position.set(...at); light.castShadow = true; light.shadow.mapSize.setScalar(4096); light.shadow.radius = 1.8; light.shadow.bias = -0.0004; light.shadow.normalBias = wide * 0.002
  Object.assign(light.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, near: 0.1, far: 60 })
  scene.add(...add, light, light.target, new HemisphereLight(above, below, soft), ...extra)
  camera.position.set(...eye); camera.lookAt(...look)
  await Promise.all([document.fonts.load('600 46px Outfit'), ...[...document.images].map(i => i.decode())])
  renderer.render(scene, camera)
  window.ready = true
}
