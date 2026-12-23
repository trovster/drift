import {
  AmbientLight, BackSide, BufferAttribute, BufferGeometry, DirectionalLight, EqualStencilFunc, FrontSide, Group, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshLambertMaterial, PerspectiveCamera, Plane, Quaternion, Scene,
  Vector3,
} from 'three'
import type { Camera, WebGLRenderer } from 'three'
import type { Place } from '../sim/Afloat.ts'
import { BOATS, BOAT_IDS } from '../sim/Boats.ts'
import type { BoatId } from '../sim/Boats.ts'
import { clamp, lerp, smooth } from '../sim/Noise.ts'
import { texture } from './Papers.ts'
import type { PaperId } from './Papers.ts'

/** Half a sheet of A4, in millimetres. */
const WIDE = 105
const LONG = 148.5
/** How steeply the sheet stands once it's folded in half, in radians. */
const TENT = 1.25
/** Only what's above the water shows, and the other way up in the reflection. */
const ABOVE = new Plane(new Vector3(0, 1, 0), 0)
const BELOW = new Plane(new Vector3(0, -1, 0), 0)
const MIRROR = new Matrix4().makeScale(1, -1, 1)
const UP = new Vector3(0, 1, 0)
const v = new Vector3(), turn = new Quaternion()

/** One corner of a triangle: where it is on the flat sheet, and in the boat. `late` is when it moves, from 0 to 1. */
interface Point { sheet: [number, number]; boat: [number, number, number]; late: number }

/** All four quarters of the sheet, as triangles, and the creases between them. */
function unfold(id: BoatId) {
  const { corners, columns, rows } = BOATS[id], triangles: Point[] = [], creases: Point[] = []
  for (const sx of [1, -1]) for (const sy of [1, -1]) {
    const at = (row: number, column: number): Point => { const [x, y, z] = corners[row]![column]!; return { sheet: [sx * columns[column]!, sy * rows[row]!], boat: [sx * x, y, -sy * z], late: column / 2 } }
    // Mirrored once, the triangles would face the other way.
    const add = (a: Point, b: Point, c: Point) => triangles.push(...(sx * sy > 0 ? [a, b, c] : [a, c, b]))
    for (let row = 0; row < 4; row++) for (let column = 0; column < 3; column++) {
      if (column < 2) creases.push(at(row, column), at(row, column + 1))
      if (row < 3) creases.push(at(row, column), at(row + 1, column))
      if (row === 3 || column === 2) continue
      add(at(row, column), at(row, column + 1), at(row + 1, column)); add(at(row, column + 1), at(row + 1, column + 1), at(row + 1, column))
    }
  }
  return { triangles, creases }
}

/** A sheet of paper that folds into a boat, and its reflection. */
export class BoatView {
  readonly root = new Group()
  readonly mirror = new Group()
  readonly id: BoatId
  private points: ReturnType<typeof unfold>
  private geometry = new BufferGeometry()
  private edges = new BufferGeometry()
  private sides = [FrontSide, BackSide].map(side => new MeshLambertMaterial({ side, flatShading: true, transparent: true, clippingPlanes: [ABOVE], polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }))
  private wet = [FrontSide, BackSide].map(side => new MeshLambertMaterial({ side, flatShading: true, transparent: true, clippingPlanes: [BELOW], stencilWrite: true, stencilFunc: EqualStencilFunc, stencilRef: 1 }))
  private lines: LineSegments<BufferGeometry, LineBasicMaterial>

  constructor(id: BoatId, paper: PaperId) {
    this.id = id
    this.points = unfold(id)
    const { triangles, creases } = this.points, n = triangles.length
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
    // The shading comes from the triangles, but the shader still wants these.
    this.geometry.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3).fill(0.577), 3))
    this.geometry.setAttribute('uv', new BufferAttribute(new Float32Array(triangles.flatMap(({ sheet: [x, y] }) => [x / WIDE / 2 + 0.5, y / LONG / 2 + 0.5])), 2))
    this.edges.setAttribute('position', new BufferAttribute(new Float32Array(creases.length * 3), 3))
    this.lines = new LineSegments(this.edges, new LineBasicMaterial({ color: '#3a3428', transparent: true, opacity: 0.3, clippingPlanes: [ABOVE] }))
    // Paper is the brightest thing on a grey day.
    for (const m of [...this.sides, ...this.wet]) m.color.setScalar(1.32)
    const meshes = this.sides.map(m => new Mesh(this.geometry, m)), copies = this.wet.map(m => new Mesh(this.geometry, m))
    for (const mesh of [...meshes, ...copies, this.lines]) mesh.frustumCulled = false
    copies.forEach(m => { m.renderOrder = 2 }); meshes.forEach(m => { m.renderOrder = 3 }); this.lines.renderOrder = 3.5
    // The reflection is under the ground, so forget how near that is before drawing it.
    copies[0]!.onBeforeRender = renderer => { renderer.state.buffers.depth.setMask(true); renderer.clearDepth() }
    this.root.scale.setScalar(0.001); this.mirror.matrixAutoUpdate = false
    this.root.add(...meshes, this.lines); this.mirror.add(...copies)
    this.setPaper(paper); this.fold(0)
  }
  setPaper(paper: PaperId) {
    for (const [i, back] of [false, true].entries()) {
      const map = texture(paper, back)
      this.sides[i]!.map?.dispose()
      for (const m of [this.sides[i]!, this.wet[i]!]) { m.map = map; m.needsUpdate = true }
    }
  }

  /** 0 is a flat sheet, facing up, and 1 is the boat: it folds in half, and then opens out. */
  fold(t: number) {
    const tilt = TENT * smooth(0, 0.42, t), up = Math.sin(tilt), flat = Math.cos(tilt)
    const move = (to: BufferGeometry, from: Point[]) => {
      const position = to.attributes.position as BufferAttribute
      from.forEach(({ sheet: [x, y], boat, late }, i) => {
        const k = smooth(0.36 + late * 0.14, 0.86 + late * 0.14, t)
        position.setXYZ(i, lerp(x, boat[0], k), lerp((LONG - Math.abs(y)) * up, boat[1], k), lerp(-y * flat, boat[2], k))
      })
      position.needsUpdate = true
    }
    move(this.geometry, this.points.triangles); move(this.edges, this.points.creases)
    // A fresh sheet has no creases yet.
    this.lines.visible = t > 0
  }
  /** Floats it in the puddle. `up` is how far it has bobbed. */
  float({ x, z, heading, leanX, leanZ }: Place, up = 0) {
    this.root.position.set(x, up, z)
    this.root.quaternion.setFromAxisAngle(UP, -heading)
    const lean = Math.hypot(leanX, leanZ)
    if (lean > 1e-5) this.root.quaternion.premultiply(turn.setFromAxisAngle(v.set(leanZ / lean, 0, -leanX / lean), lean))
    this.reflect()
  }
  /** Call this after moving it. The reflection fades as it goes up. */
  reflect() {
    this.root.updateMatrixWorld()
    this.mirror.matrix.multiplyMatrices(MIRROR, this.root.matrixWorld); this.mirror.updateMatrixWorld(true)
    const near = smooth(0.7, 0.02, this.root.position.y)
    this.mirror.visible = near > 0; for (const m of this.wet) m.opacity = 0.42 * near
  }
  /** The box around it on the screen, in CSS pixels. */
  box(camera: Camera, width: number, height: number) {
    const position = this.geometry.attributes.position as BufferAttribute
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(this.root.matrixWorld)
      if (v.y < 0) continue
      v.project(camera)
      const x = (v.x + 1) / 2 * width, y = (1 - v.y) / 2 * height
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
    return { x: (left + right) / 2, y: (top + bottom) / 2, wide: (right - left) / 2, high: (bottom - top) / 2 }
  }
  dispose() {
    this.root.removeFromParent(); this.mirror.removeFromParent()
    this.geometry.dispose(); this.edges.dispose(); this.lines.material.dispose()
    for (const m of this.sides) { m.map?.dispose(); m.dispose() }
    for (const m of this.wet) m.dispose()
  }
}

/** Small pictures of every boat in one paper, for the chooser. They are drawn in a corner of the game's own canvas, just before the next frame covers them. */
export function portraits(renderer: WebGLRenderer, paper: PaperId, width = 132, height = 92) {
  const scene = new Scene(), camera = new PerspectiveCamera(20, width / height, 0.01, 5), sun = new DirectionalLight('#fff3da', 1.9), canvas = renderer.domElement
  sun.position.set(-0.6, 1.2, 1)
  scene.add(sun, new AmbientLight('#dfeaf5', 1.7))
  const ratio = renderer.getPixelRatio(), pictures = {} as Record<BoatId, string>, full = canvas.clientHeight, alpha = renderer.getClearAlpha()
  renderer.setClearAlpha(0); renderer.setScissorTest(true)
  for (const id of BOAT_IDS) {
    const view = new BoatView(id, paper), w = clamp(width, 1, canvas.clientWidth), h = clamp(height, 1, full), back = id === 'tub' ? 0.56 : id === 'canoe' ? 0.92 : 0.8
    view.fold(1); view.float({ x: 0, z: 0, heading: -0.5, leanX: 0, leanZ: 0 })
    scene.add(view.root)
    const middle = id === 'classic' ? 0.047 : 0.02
    camera.position.set(0, middle + back * 0.42, back * 0.9); camera.lookAt(0, middle, 0)
    renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h)
    renderer.render(scene, camera)
    const copy = document.createElement('canvas')
    copy.width = w * ratio; copy.height = h * ratio
    copy.getContext('2d')!.drawImage(canvas, 0, canvas.height - copy.height, copy.width, copy.height, 0, 0, copy.width, copy.height)
    pictures[id] = copy.toDataURL()
    view.dispose()
  }
  renderer.setClearAlpha(alpha); renderer.setScissorTest(false)
  renderer.setViewport(0, 0, canvas.clientWidth, full)
  return pictures
}
