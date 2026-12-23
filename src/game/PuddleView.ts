import { AlwaysStencilFunc, BufferAttribute, BufferGeometry, Color, Group, Mesh, ReplaceStencilOp, ShaderMaterial, Vector4 } from 'three'
import { mulberry32 } from '../sim/Noise.ts'
import { PUDDLE, wobble } from '../sim/Puddle.ts'
import { SKY } from './Shapes.ts'

/** How many ripples there can be at once. The oldest makes way for a new one. */
const RINGS = 32
const SIDES = 120
const DROPS = 420

/** The water is one flat shape, and its shader draws the ripples, the rain on it and the sky in it. */
const FRAGMENT = /* glsl */`
uniform float uTime, uRain, uWet;
uniform vec4 uRings[${RINGS}]; // Where, when and how strong.
uniform vec3 uDeep, uWater, uSky, uPale, uTrough;
varying vec2 vAt;
varying float vOut;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** A line of some width, with smooth edges. */
float stripe(float x, float wide, float soft) { return 1.0 - smoothstep(wide - soft, wide + soft, abs(x)); }

/** The rings where raindrops land: a drop in every square of a grid, somewhere new each time. */
float rain(vec2 at, vec2 pixel, float size, float seed) {
  vec2 cell = floor(at / size);
  float own = hash(cell + seed), beat = uTime * (0.45 + own * 0.35) + own * 9.0, turn = floor(beat), t = fract(beat) * 1.6;
  if (t > 1.0 || hash(cell + turn * 0.37 + seed) > uRain) return 0.0;
  vec2 middle = (cell + 0.32 + 0.36 * vec2(hash(cell + turn * 1.3 + seed), hash(cell.yx + turn * 0.7 + seed))) * size, away = at - middle;
  float d = length(away), soft = dot(abs(away) / max(d, 1e-4), pixel) * 0.7, front = t * size * 0.3;
  return (stripe(d - front, 0.0022, soft) + 0.6 * stripe(d - front * 0.5, 0.0018, soft)) * (1.0 - t);
}

void main() {
  vec2 pixel = fwidth(vAt);
  float light = 0.0, dark = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 ring = uRings[i];
    float age = uTime - ring.z, big = ring.w, life = 1.1 + 2.3 * big;
    if (big <= 0.0 || age > life) continue;
    // A stronger ripple is wider, goes faster and has more rings.
    vec2 away = vAt - ring.xy;
    float d = length(away), gap = 0.05 + 0.06 * big, x = ((0.16 + 0.3 * big) * age - d) / gap, n = floor(x), rings = 2.0 + floor(big * 1.9);
    if (x < 0.0 || n >= rings) continue;
    float soft = dot(abs(away) / max(d, 1e-4), pixel) / gap * 0.7, old = age / life, much = (1.0 - old) * (1.0 - n / (rings + 0.6)) * min(1.0, 0.45 + big);
    light = max(light, stripe(fract(x) - 0.3, 0.13 - 0.05 * old, soft) * much);
    dark = max(dark, stripe(fract(x) - 0.68, 0.17, soft) * much);
  }
  light *= uWet; dark *= uWet;
  // The sky in the water, in long flat shapes that the ripples break up.
  vec2 p = vAt + vec2(0.0, (light - dark) * 0.05);
  float cloud = sin(p.x * 1.3 + uTime * 0.05) + sin(p.x * 2.9 - p.y * 5.2 + 1.7) * 0.7 + sin(p.y * 7.6 + p.x * 0.8 - uTime * 0.07) * 0.9;
  float edge = fwidth(cloud);
  vec3 colour = mix(uDeep, uWater, smoothstep(0.45, 1.0, vOut));
  colour = mix(colour, uSky, 0.5 * smoothstep(0.95 - edge, 0.95 + edge, cloud) + 0.28 * smoothstep(1.45 - edge, 1.45 + edge, cloud));
  colour = mix(colour, uTrough, dark * 0.62);
  float drops = max(rain(vAt, pixel, 0.31, 1.0), rain(vAt + 0.17, pixel, 0.23, 7.0));
  colour = mix(colour, uPale, max(light, drops * 0.42 * uWet));
  float shore = fwidth(vOut);
  colour = mix(colour, uPale, 0.4 * smoothstep(0.988 - shore, 0.988, vOut));
  gl_FragColor = vec4(colour, mix(0.84, 0.6, smoothstep(0.55, 1.0, vOut)));
  #include <colorspace_fragment>
}`

export class PuddleView {
  readonly root = new Group()
  private rings = Array.from({ length: RINGS }, () => new Vector4(0, 0, -99, 0))
  private next = 0
  private water: ShaderMaterial
  private rain: ShaderMaterial

  constructor(calm: boolean) {
    const colour = (c: string) => ({ value: new Color(c) })
    this.water = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: calm ? 0.35 : 0.8 }, uRings: { value: this.rings }, uDeep: colour('#3f7f91'), uWater: colour('#5f9cab'), uSky: colour('#9ccdd2'), uPale: colour('#eefaf8'), uTrough: colour('#316b7c') },
      vertexShader: 'attribute float out_; varying vec2 vAt; varying float vOut; void main() { vAt = position.xz; vOut = out_; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: FRAGMENT,
      // It marks where the water is, for the reflection.
      transparent: true, depthWrite: false, stencilWrite: true, stencilFunc: AlwaysStencilFunc, stencilRef: 1, stencilZPass: ReplaceStencilOp,
    })
    const at: number[] = [], out: number[] = [], edge = (i: number) => { const a = i / SIDES * Math.PI * 2, r = wobble(a); return [Math.cos(a) * r * PUDDLE.x, 0.004, Math.sin(a) * r * PUDDLE.z] }
    for (let i = 0; i < SIDES; i++) { at.push(0, 0.004, 0, ...edge(i + 1), ...edge(i)); out.push(0, 1, 1) }
    const pool = new BufferGeometry()
    pool.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); pool.setAttribute('out_', new BufferAttribute(new Float32Array(out), 1))
    const water = new Mesh(pool, this.water); water.renderOrder = 1

    // Thin streaks. The camera never turns, so they can all face the same way.
    const random = mulberry32(12), from: number[] = [], corner: number[] = []
    for (let i = 0; i < DROPS; i++) {
      const p = [random(), random(), random()]
      for (const c of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const) { from.push(...p); corner.push(...c) }
    }
    const streaks = new BufferGeometry()
    streaks.setAttribute('position', new BufferAttribute(new Float32Array(from), 3)); streaks.setAttribute('corner', new BufferAttribute(new Float32Array(corner), 2))
    if (calm) streaks.setDrawRange(0, DROPS / 4 * 6)
    this.rain = new ShaderMaterial({
      uniforms: { uTime: this.water.uniforms.uTime!, uWet: this.water.uniforms.uWet!, uColour: { value: new Color(SKY).lerp(new Color('#ffffff'), 0.7) } },
      vertexShader: /* glsl */`
        attribute vec2 corner; varying float vFade; uniform float uTime;
        void main() {
          // A box of rain that stays around the camera, without the drops moving with it.
          vec3 size = vec3(9.0, 4.2, 6.5), p = position * size;
          p.x = mod(p.x - cameraPosition.x, size.x) + cameraPosition.x - size.x / 2.0;
          p.z = cameraPosition.z - 0.7 - mod(cameraPosition.z - p.z, size.z);
          p.y = mod(p.y - uTime * (4.6 + position.x * 1.2), size.y);
          float far = cameraPosition.z - p.z;
          p.x += corner.x * (0.0007 + far * 0.0004) - corner.y * 0.02; p.y += corner.y * (0.13 + position.z * 0.1);
          vFade = corner.y * smoothstep(0.6, 1.6, far);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'uniform vec3 uColour; uniform float uWet; varying float vFade; void main() { gl_FragColor = vec4(uColour, (vFade * 0.4 + 0.02) * uWet);\n#include <colorspace_fragment>\n}',
      transparent: true, depthWrite: false,
    })
    const drops = new Mesh(streaks, this.rain); drops.frustumCulled = false; drops.renderOrder = 5
    this.root.add(water, drops)
  }
  get time() { return this.water.uniforms.uTime!.value as number }
  set time(t: number) { this.water.uniforms.uTime!.value = t }
  /** How much of the rain and the ripples shows, from 0 to 1. */
  set wet(k: number) { this.water.uniforms.uWet!.value = k }
  /** Starts a ripple. `big` is from just over 0 to 1. */
  ring(x: number, z: number, big: number) { this.rings[this.next]!.set(x, z, this.time, big); this.next = (this.next + 1) % RINGS }
}
