import { DirectionalLight, HemisphereLight, NoToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { Afloat, STEP } from '../sim/Afloat.ts'
import type { Place } from '../sim/Afloat.ts'
import { BOATS, BOAT_IDS } from '../sim/Boats.ts'
import type { BoatId } from '../sim/Boats.ts'
import { clamp, lerp, smooth } from '../sim/Noise.ts'
import { out } from '../sim/Puddle.ts'
import { BoatView, portraits } from './BoatView.ts'
import { Haptics } from './Haptics.ts'
import { Input } from './Input.ts'
import { PAPERS, PAPER_IDS, sheet } from './Papers.ts'
import type { PaperId } from './Papers.ts'
import { PuddleView } from './PuddleView.ts'
import { SKY } from './Shapes.ts'
import { Sound, readMuted, saveMuted } from './Sound.ts'
import { YardView } from './YardView.ts'

export interface Options { boat?: BoatId; paper?: PaperId; /** `puddle` skips the folding. */ at?: 'puddle'; stats: boolean }
type State = 'making' | 'folding' | 'playing' | 'paused'
/** Where the camera is, what it looks at, and where that sits on the screen. */
interface Shot { eye: Vector3; at: Vector3; fov: number; /** The middle of the picture, in pixels from the middle of the screen. */ dx: number; dy: number }

const KEY = 'drift:boat'
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
/** Seconds for the sheet to fold and reach the water, and for the camera to go back for another. */
const FOLD = 2.7
const BACK = 1.4
/** Seconds before the buttons fade. */
const QUIET = 3
/** Where the sheet hangs over the puddle, how far it's tipped towards you, and how the boat sits when it lands. */
const HANG = new Vector3(0, 0.66, 0.7)
const TIPPED = 1.12
const START: Place = { x: 0, z: 0.1, heading: -0.4, leanX: 0, leanZ: 0 }
/** Metres between the small ripples that a moving boat leaves. */
const WAKE = 0.17
/** Milliseconds on. */
const FEEL = [14]
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const v = new Vector3()

export class Game {
  readonly renderer: WebGLRenderer
  state: State = 'making'
  sound?: Sound
  boat!: BoatView
  afloat: Afloat
  puddle: PuddleView
  private scene = new Scene()
  private camera = new PerspectiveCamera(40, 1, 0.05, 60)
  private input: Input
  private haptics: Haptics
  private root: HTMLElement
  private id: BoatId
  private paper: PaperId
  private muted = readMuted()
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  private coarse = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch')

  private taps = 0
  /** Metres since the last small ripple, and when the last big one was. */
  private gone = 0
  private rung = -1
  /** Seconds since the folding began. */
  private folded = 0

  private from?: Shot
  private moving = 1
  private travel = FOLD
  private shot?: Shot
  /** What the camera follows. */
  private look = new Vector3(START.x, 0, START.z)
  private free = { x: 0, y: 0, wide: 1, high: 1 }

  private pictured?: PaperId
  private shown = false
  private accumulator = 0
  private last = 0
  private quiet = 0
  private width = 1
  private height = 1
  private ratio: number
  private slow = { time: 0, frames: 0 }
  private stats?: HTMLElement
  private lock?: WakeLockSentinel
  private controller = new AbortController()

  constructor(root: HTMLElement, options: Options) {
    this.root = root
    const canvas = root.querySelector('canvas')!, view = byId('view')
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = NoToneMapping
    this.renderer.setClearColor(SKY, 1)
    this.renderer.localClippingEnabled = true
    this.ratio = Math.min(devicePixelRatio, 2)
    if (this.coarse) root.classList.add('touched')

    const kept = readBoat(), yard = new YardView(), light = new DirectionalLight('#fff1d6', 1.5)
    this.id = options.boat ?? kept.boat ?? 'classic'; this.paper = options.paper ?? kept.paper ?? 'red'
    this.afloat = new Afloat(this.id, START)
    this.puddle = new PuddleView(this.calm)
    light.position.set(-5, 9, 7)
    this.scene.fog = yard.fog
    this.scene.add(yard.root, this.puddle.root, light, new HemisphereLight('#e4f0f2', '#8b9a9a', 2.2))
    this.choices(); this.remake()

    const { signal } = this.controller, on = (id: string, act: () => void) => byId(id).addEventListener('click', e => {
      // After a click or a tap, Space pushes the boat again instead of pressing the button.
      if (e.detail) byId(id).blur()
      this.wake(); act()
    }, { signal })
    byId('choose').addEventListener('submit', e => { e.preventDefault(); this.wake(); this.start() }, { signal })
    on('pause', () => this.pause()); on('resume', () => this.pause()); on('remake', () => this.make()); on('again', () => this.make()); on('mute', () => this.mute()); on('photo', () => this.photo())
    this.haptics = new Haptics(view)
    for (const id of ['pause', 'mute', 'photo', 'again']) this.haptics.button(byId(id))
    this.input = new Input(view, {
      tap: (x, y) => this.tap(x, y), push: way => { this.wake(); if (this.state === 'playing') this.push(way && { x: -way[0], z: -way[1] }) },
      pause: () => this.pause(), mute: () => this.mute(), photo: () => { if (this.state === 'playing' || this.state === 'paused') this.photo() }, again: () => { if (this.state === 'playing' || this.state === 'paused') this.make() },
    })
    for (const type of ['pointermove', 'pointerdown', 'keydown'] as const) addEventListener(type, e => {
      this.quiet = 0
      if (e instanceof PointerEvent && e.pointerType === 'touch' && !this.coarse) { this.coarse = true; root.classList.add('touched') }
    }, { signal, passive: true })
    document.addEventListener('visibilitychange', () => { this.sound?.setActive(!document.hidden && this.state !== 'paused'); if (!document.hidden) this.stayAwake() }, { signal })
    if (options.stats) { this.stats = document.createElement('output'); this.stats.className = 'stats'; root.append(this.stats) }
    byId('mute').setAttribute('aria-pressed', String(this.muted))

    const sizer = new ResizeObserver(() => { this.resize(); if (this.state === 'paused') this.draw(0) })
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    this.resize()
    if (options.at) { this.folded = FOLD; this.boat.fold(1); this.go('playing') }
    this.last = performance.now()
    this.renderer.setAnimationLoop(now => this.frame(now))
  }

  // Making

  private choices() {
    const papers = this.root.querySelector('.papers div')!, designs = this.root.querySelector('.designs div')!
    const option = (group: string, id: string, name: string, checked: boolean, body: HTMLElement) => {
      const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: group, value: id, checked })
      label.append(input, body)
      if (group === 'paper') { input.setAttribute('aria-label', name); label.title = name } else label.append(name)
      input.addEventListener('change', () => { if (group === 'paper') this.paper = id as PaperId; else this.id = id as BoatId; this.wake(); this.sound?.tap(); this.remake() }, { signal: this.controller.signal })
      return label
    }
    for (const id of PAPER_IDS) {
      const swatch = document.createElement('span'), paper = PAPERS[id]
      if ('ink' in paper) swatch.style.background = paper.ink
      else {
        // A corner of the real thing.
        const crop = document.createElement('canvas'), size = id === 'news' ? 420 : 190
        crop.width = 96; crop.height = 96
        crop.getContext('2d')!.drawImage(sheet(id), id === 'news' ? 60 : id === 'lined' ? 70 : 10, id === 'news' ? 190 : 110, size, size, 0, 0, 96, 96)
        swatch.style.backgroundImage = `url(${crop.toDataURL()})`
      }
      papers.append(option('paper', id, paper.name, id === this.paper, swatch))
    }
    for (const id of BOAT_IDS) designs.append(option('design', id, BOATS[id].name, id === this.id, Object.assign(new Image(), { alt: '', width: 132, height: 92 })))
  }
  /** Hangs up a fresh sheet of the chosen paper. */
  private remake() {
    if (this.boat?.id === this.id) this.boat.setPaper(this.paper)
    else {
      this.boat?.dispose()
      this.boat = new BoatView(this.id, this.paper)
      this.scene.add(this.boat.root, this.boat.mirror)
    }
    this.boat.fold(0)
    byId('about').textContent = `${BOATS[this.id].about}.`
    try { localStorage.setItem(KEY, `${this.id},${this.paper}`) } catch { /* Storage may be disabled. */ }
  }
  private make() {
    if (this.state === 'making') return
    this.sound?.setActive(true); this.sound?.turnOver()
    this.go('making', BACK)
    this.remake()
  }
  private start() {
    if (this.state !== 'making') return
    ;(document.activeElement as HTMLElement | null)?.blur()
    this.folded = 0
    this.sound?.fold(FOLD * 0.8)
    this.look.set(START.x, 0, START.z)
    this.go('folding', FOLD)
  }
  /** The sheet folds as it comes down to the water. */
  private folds(dt: number) {
    this.folded += dt
    this.boat.fold(clamp(this.folded / FOLD / 0.86, 0, 1))
    if (this.folded < FOLD) return
    this.boat.fold(1)
    this.afloat = new Afloat(this.id, START)
    this.afloat.tap({ x: 0.3, z: -0.4 }); this.afloat.v.x *= 0.12; this.afloat.v.z *= 0.12 // Only a wobble.
    this.accumulator = 0
    this.puddle.ring(START.x, START.z, 1)
    this.sound?.splash()
    this.go('playing')
  }

  // Playing

  private tap(clientX: number, clientY: number) {
    this.wake()
    if (this.state !== 'playing') return
    const canvas = this.renderer.domElement.getBoundingClientRect(), x = clientX - canvas.left, y = clientY - canvas.top, box = this.boat.box(this.camera, this.width, this.height), dx = x - box.x, dy = y - box.y
    // Fingers are bigger than boats, so there's some room around it.
    if (Math.abs(dx) < Math.max(box.wide + 14, 45) && Math.abs(dy) < Math.max(box.high + 14, 45)) {
      const from = { x: dx / Math.max(box.wide, 30), z: dy / Math.max(box.high, 30) }
      return this.push(Math.hypot(from.x, from.z) < 0.3 ? undefined : from)
    }
    const { camera } = this, way = v.set(x / this.width * 2 - 1, 1 - y / this.height * 2, 0.5).unproject(camera).sub(camera.position)
    if (way.y >= 0) return
    const far = -camera.position.y / way.y, px = camera.position.x + way.x * far, pz = camera.position.z + way.z * far
    if (out(px, pz) < 1) { this.puddle.ring(px, pz, 0.6); this.sound?.plink(false) }
  }
  /** Sends the boat away from a place on it, or the way it points. */
  private push(from?: { x: number; z: number }) {
    const { afloat, puddle } = this, way = afloat.tap(from), [long, wide] = this.size
    this.taps++
    this.haptics.play(FEEL); this.sound?.plink(true)
    // The ripple starts where the finger was, at the side of the hull.
    if (puddle.time - this.rung > 0.09) {
      const a = Math.atan2(way.z, way.x) - afloat.heading, edge = Math.hypot(long * Math.cos(a), wide * Math.sin(a)) * 0.85
      this.rung = puddle.time
      puddle.ring(afloat.x - way.x * edge, afloat.z - way.z * edge, 1)
    }
    this.hint()
  }
  /** Half as long and half as wide as the boat, in metres. */
  private get size() { const [, , rim] = BOATS[this.id].corners; return [rim[2][0] / 1000, rim[0][2] / 1000] as const }
  private playing(dt: number) {
    const { afloat, puddle } = this
    this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP
      afloat.step()
      this.gone += afloat.speed * STEP
      if (this.gone < WAKE) continue
      this.gone = 0
      if (afloat.speed > 0.07) { const back = this.size[0] * 0.55; puddle.ring(afloat.x - Math.cos(afloat.heading) * back, afloat.z - Math.sin(afloat.heading) * back, 0.06 + 0.3 * Math.min(1, afloat.speed / 0.7)) }
    }
    this.quiet += dt
    this.root.classList.toggle('quiet', this.quiet > QUIET)
  }

  // Everything around the game

  /** `travel` is how many seconds the camera takes to get there. */
  private go(state: State, travel = 0) {
    this.state = state; this.root.dataset.state = state
    if (travel && this.shot) { this.from = { ...this.shot, eye: this.shot.eye.clone(), at: this.shot.at.clone() }; this.moving = 0; this.travel = travel }
    this.quiet = 0; this.root.classList.remove('quiet')
    this.space(); this.hint(); this.stayAwake()
  }
  /** Starts the sound. iOS only allows it during a press. */
  private wake() {
    try { this.sound ??= new Sound(this.muted); if (this.state !== 'paused') this.sound.setActive(true) } catch { /* Sound is optional. */ }
  }
  private pause() {
    if (this.state === 'paused') { this.go('playing'); this.sound?.setActive(true); return }
    if (this.state !== 'playing') return
    this.go('paused')
    this.haptics.stop(); this.sound?.setActive(false)
    void this.lock?.release()
    byId('resume').focus({ preventScroll: true })
  }
  private mute() {
    this.muted = !this.muted
    saveMuted(this.muted); this.sound?.setMuted(this.muted); byId('mute').setAttribute('aria-pressed', String(this.muted))
  }
  /** Saves the view. The lettering and buttons aren't on the canvas, so they stay out of the picture. */
  private photo() {
    // Draw the same frame again, because the browser empties the canvas once it has been shown.
    this.renderer.render(this.scene, this.camera)
    this.renderer.domElement.toBlob(blob => { if (blob) void save(blob) })
    const flash = this.root.querySelector('.flash')!
    flash.classList.add('on'); setTimeout(() => flash.classList.remove('on'), 60)
  }
  private stayAwake() {
    if (this.state !== 'playing' || (this.lock && !this.lock.released)) return
    navigator.wakeLock?.request('screen').then(lock => { this.lock = lock }, () => {})
  }
  private hint() {
    const { coarse, taps } = this, text = this.state !== 'playing' || taps > 2 ? '' : taps ? `It goes away from ${coarse ? 'your finger' : 'where you click'}` : coarse ? 'Tap the boat' : 'Click the boat, or use the arrow keys', hint = byId('hint')
    if (text && hint.textContent !== text) hint.textContent = text
    hint.classList.toggle('off', !text)
  }

  /** The part of the screen that's free for the paper. */
  private space() {
    if (this.state !== 'making') return
    const box = this.renderer.domElement.getBoundingClientRect(), panel = this.root.querySelector('.make .panel')!.getBoundingClientRect(), title = this.root.querySelector('.make header')!.getBoundingClientRect()
    // On a short screen the title is beside the sheet instead of above the panel.
    if (this.width > this.height) { const x = this.height < 520 ? title.right - box.left : 0; this.free = { x, y: 0, wide: panel.left - box.left - x, high: this.height } }
    else this.free = { x: 0, y: title.bottom - box.top, wide: this.width, high: panel.top - title.bottom }
  }
  private resize() {
    const { clientWidth, clientHeight } = this.renderer.domElement
    if (!clientWidth || !clientHeight) return
    this.width = clientWidth; this.height = clientHeight
    this.renderer.setPixelRatio(Math.min(this.ratio, 2560 / this.width))
    this.renderer.setSize(this.width, this.height, false)
    this.camera.aspect = this.width / this.height
    this.space()
  }
  /** Draws fewer pixels if the device can't keep up. */
  private pace(ms: number) {
    const s = this.slow
    if (ms > 250) { s.time = s.frames = 0; return }
    s.time += ms; s.frames++
    if (s.time < 3000) return
    if (s.time / s.frames > 21 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.resize() }
    s.time = s.frames = 0
  }

  // Every frame

  private frame(now: number) {
    const ms = now - this.last, dt = clamp(ms / 1000, 0, 0.1)
    this.last = now
    if (this.state === 'paused') return
    this.pace(ms)
    this.puddle.time += dt
    if (this.state === 'folding') this.folds(dt)
    else if (this.state === 'playing') this.playing(dt)
    this.sound?.update(this.state === 'playing' ? this.afloat.speed : 0)
    this.draw(dt)
    if (this.stats) {
      const { triangles, calls } = this.renderer.info.render, { x, z, speed } = this.afloat
      this.stats.textContent = `${(1000 / ms).toFixed(0)} fps  ${this.renderer.domElement.width}×${this.renderer.domElement.height}  ${(triangles / 1000).toFixed(1)}k tris  ${calls} calls\n${x.toFixed(2)}, ${z.toFixed(2)}  ${speed.toFixed(2)} m/s`
    }
  }

  private draw(dt: number) {
    const { boat, camera, puddle: { time } } = this
    if (this.pictured !== this.paper) {
      this.pictured = this.paper
      const pictures = portraits(this.renderer, this.paper), images = this.root.querySelectorAll<HTMLImageElement>('.designs img')
      BOAT_IDS.forEach((id, i) => { images[i]!.src = pictures[id] })
    }
    if (this.state === 'making' || this.state === 'folding') {
      const t = this.state === 'folding' ? this.folded / FOLD : 0, down = smooth(0.62, 1, t), over = smooth(0.1, 0.9, t), sway = (this.calm ? 0.3 : 1) * (1 - smooth(0, 0.3, t))
      boat.root.position.set(lerp(HANG.x, START.x, over), lerp(HANG.y + 0.006 * Math.sin(time * 1.3) * sway, 0, down * down), lerp(HANG.z, START.z, over))
      boat.root.rotation.set(TIPPED * (1 - smooth(0.12, 0.7, t)) + 0.05 * Math.sin(time * 0.9) * sway, -START.heading * smooth(0.4, 1, t) + 0.09 * Math.sin(time * 0.7) * sway, 0.03 * Math.sin(time * 1.1) * sway, 'YXZ')
      boat.reflect()
    } else {
      const at = this.afloat.between(this.accumulator / STEP), rock = this.calm ? 0.35 : 1
      at.leanX = at.leanX * rock + 0.012 * Math.sin(time * 1.4) * rock; at.leanZ = at.leanZ * rock + 0.016 * Math.sin(time * 1.1 + 1) * rock
      boat.float(at, 0.0016 * Math.sin(time * 1.9))
      this.look.x += (at.x - this.look.x) * ease(4.2, dt); this.look.z += (at.z - this.look.z) * ease(4.2, dt)
    }

    const target = this.state === 'making' ? this.over() : this.beside()
    this.moving = Math.min(1, this.moving + dt / this.travel)
    if (this.from && this.moving < 1) {
      const t = smooth(0, 1, this.moving), { from } = this
      target.eye.lerpVectors(from.eye, target.eye, t); target.at.lerpVectors(from.at, target.at, t)
      for (const k of ['fov', 'dx', 'dy'] as const) target[k] = lerp(from[k], target[k], t)
    }
    this.shot = target
    camera.position.copy(target.eye); camera.lookAt(target.at)
    camera.fov = target.fov
    camera.setViewOffset(this.width, this.height, -target.dx, -target.dy, this.width, this.height)
    camera.updateMatrixWorld()
    this.renderer.render(this.scene, camera)
    if (!this.shown) { this.shown = true; window.loaded(1); byId('splash').classList.add('gone') }
  }
  /** In front of the sheet, so that it fits the free space with a little to spare. */
  private over(): Shot {
    const { free } = this, fov = 40, each = Math.max(0.297 * 1.42 / free.high, 0.21 * 1.7 / free.wide, 0.3 / 380), back = each * this.height / (2 * Math.tan(fov * Math.PI / 360)), tilt = 0.3
    return { eye: new Vector3(0, Math.sin(tilt) * back, Math.cos(tilt) * back).add(HANG), at: HANG.clone(), fov, dx: free.x + free.wide / 2 - this.width / 2, dy: free.y + free.high / 2 - this.height / 2 }
  }
  /** Always from the same side, a little above the water, with the boat below the middle so that the school shows behind it. */
  private beside(): Shot {
    const { width, height, look } = this, tall = smooth(1, 0.6, width / height), fov = 40 + tall * 8, long = clamp(Math.min(width, height) * 0.29, 96, 210), back = 0.2 / long * height / (2 * Math.tan(fov * Math.PI / 360)), tilt = 0.4 - tall * 0.05
    return { eye: new Vector3(look.x, look.y + Math.sin(tilt) * back, look.z + Math.cos(tilt) * back), at: look.clone(), fov, dx: 0, dy: height * (0.14 + tall * 0.07) }
  }

  dispose() {
    this.controller.abort(); this.renderer.setAnimationLoop(null)
    this.input.dispose(); this.sound?.dispose(); void this.lock?.release(); this.stats?.remove(); this.boat.dispose(); this.renderer.dispose()
    for (const group of this.root.querySelectorAll('fieldset div')) group.replaceChildren()
  }
}

function readBoat(): { boat?: BoatId; paper?: PaperId } {
  try {
    const [boat, paper] = (localStorage.getItem(KEY) ?? '').split(',')
    return { boat: BOAT_IDS.find(id => id === boat), paper: PAPER_IDS.find(id => id === paper) }
  } catch { return {} }
}
async function save(blob: Blob) {
  const file = new File([blob], 'drift.png', { type: blob.type })
  // On an iPhone or iPad only the share sheet can save to Photos.
  if ('standalone' in navigator && navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }) } catch (error) { if ((error as Error).name === 'AbortError') return }
  }
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
