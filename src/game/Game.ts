import { DirectionalLight, HemisphereLight, NoToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { STEP } from '../sim/Afloat.ts'
import type { Afloat, Place } from '../sim/Afloat.ts'
import { BOATS, BOAT_IDS, HALF } from '../sim/Boats.ts'
import type { BoatId } from '../sim/Boats.ts'
import { Fleet } from '../sim/Fleet.ts'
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
/** A boat in the puddle: how it looks, metres since its last small ripple, and when it landed and last had a big one. */
interface Boat { view: BoatView; gone: number; born: number; rung: number }

const KEY = 'drift:boat'
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
/** Seconds for the sheet to fold, for the camera to go up over it or back to the boats, and for a boat to sink. */
const FOLD = 2.7
const BACK = 1.4
const SINK = 1.4
/** Seconds before the buttons fade. */
const QUIET = 3
/** The way a new boat points. */
const HEADING = -0.4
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
  readonly fleet = new Fleet()
  readonly boats = new Map<Afloat, Boat>()
  /** The one that the camera follows and the keys push. */
  chosen?: Afloat
  /** The sheet on the water, and then the boat it's turning into. */
  making?: BoatView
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

  /** For the hints: every push, those since the last boat was made, and whether you've switched boats. */
  private done = { taps: 0, since: 0, switched: false }
  /** From 0, while you're choosing and nothing moves, to 1, when it's raining. */
  private wet = 0
  private sinking: { view: BoatView; at: Place; time: number }[] = []
  /** Where the sheet lies. */
  private spot = this.fleet.spot()
  /** Seconds since the folding began. */
  private folded = 0

  private from?: Shot
  private moving = 1
  private travel = FOLD
  private shot?: Shot
  /** Where the camera looks, and how quickly it follows the boat. It sets off slowly for another one. */
  private look = new Vector3()
  private follow = 4.2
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
    on('pause', () => this.pause()); on('resume', () => this.pause()); on('out', () => this.clear()); on('add', () => this.make()); on('back', () => this.back()); on('next', () => this.next()); on('mute', () => this.mute()); on('photo', () => this.photo())
    this.haptics = new Haptics(view)
    for (const id of ['add', 'next', 'pause', 'mute', 'photo']) this.haptics.button(byId(id))
    this.input = new Input(view, {
      tap: (x, y) => this.tap(x, y), push: way => { this.wake(); if (this.state === 'playing') this.push(way && { x: -way[0], z: -way[1] }); else if (!way) this.start() },
      next: () => this.next(), pause: () => { if (this.state === 'making') this.back(); else this.pause() }, mute: () => this.mute(), photo: () => { if (this.state === 'playing' || this.state === 'paused') this.photo() }, add: () => this.make(),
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
    if (options.at) { this.wet = 1; this.land() }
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
  /** Lays a fresh sheet of the chosen paper on the water. */
  private remake() {
    if (this.making?.id === this.id) this.making.setPaper(this.paper)
    else {
      this.making?.dispose()
      this.making = new BoatView(this.id, this.paper)
      this.scene.add(this.making.root, this.making.mirror)
    }
    this.making.fold(0); this.folded = 0
    byId('about').textContent = `${BOATS[this.id].about}.`
    try { localStorage.setItem(KEY, `${this.id},${this.paper}`) } catch { /* Storage may be disabled. */ }
  }
  /** Back to the paper. The boats that are out stay out. */
  private make() {
    if (this.state !== 'playing' && this.state !== 'paused') return
    this.sound?.setActive(true); this.sound?.turnOver()
    byId('back').hidden = !this.fleet.boats.length
    this.spot = this.fleet.spot()
    this.remake()
    this.go('making', BACK)
    this.root.querySelector<HTMLElement>('.papers :checked')!.focus({ preventScroll: true }) // For the arrow keys.
  }
  /** Changes your mind about another one. */
  private back() {
    if (this.state !== 'making' || !this.chosen) return
    this.making?.dispose(); this.making = undefined
    this.look.set(this.chosen.x, 0, this.chosen.z)
    this.go('playing', BACK)
  }
  private start() {
    if (this.state !== 'making') return
    ;(document.activeElement as HTMLElement | null)?.blur()
    const old = this.fleet.room()
    if (old) this.sink(old)
    this.sound?.fold(FOLD * 0.8)
    this.look.set(this.spot.x, 0, this.spot.z)
    this.go('folding', FOLD)
  }
  private folds(dt: number) {
    this.folded += dt
    this.making!.fold(clamp(this.folded / FOLD / 0.86, 0, 1))
    if (this.folded >= FOLD) this.land()
  }
  /** The finished boat is on its own. */
  private land() {
    const { spot: { x, z }, puddle } = this, view = this.making!, boat = this.chosen = this.fleet.add(this.id, { x, z, heading: HEADING })
    this.making = undefined
    view.fold(1)
    this.boats.set(boat, { view, gone: 0, born: puddle.time, rung: -1 })
    boat.tap({ x: 0.3, z: -0.4 }); boat.v.x *= 0.12; boat.v.z *= 0.12 // Only a wobble.
    this.look.set(x, 0, z); this.done.since = 0
    puddle.ring(x, z, 1); this.sound?.splash()
    this.go('playing')
  }
  private sink(boat: Afloat) {
    this.sinking.push({ view: this.boats.get(boat)!.view, at: boat.between(1), time: 0 })
    this.boats.delete(boat)
    if (this.chosen === boat) this.chosen = undefined
  }
  /** Takes every boat out, and starts again with the first sheet. */
  private clear() {
    for (const boat of this.fleet.boats) this.sink(boat)
    this.fleet.boats = []
    this.make()
  }

  // Playing

  private tap(clientX: number, clientY: number) {
    this.wake()
    if (this.state !== 'playing') return
    const canvas = this.renderer.domElement.getBoundingClientRect(), x = clientX - canvas.left, y = clientY - canvas.top
    let least = 1, hit: { boat: Afloat; from: { x: number; z: number } } | undefined
    for (const [boat, { view }] of this.boats) {
      if (v.copy(view.root.position).applyMatrix4(this.camera.matrixWorldInverse).z > -0.1) continue // Behind you.
      // Fingers are bigger than boats, so there's some room around each one.
      const box = view.box(this.camera, this.width, this.height), dx = x - box.x, dy = y - box.y, away = Math.max(Math.abs(dx) / Math.max(box.wide + 14, 45), Math.abs(dy) / Math.max(box.high + 14, 45))
      if (away < least) { least = away; hit = { boat, from: { x: dx / Math.max(box.wide, 30), z: dy / Math.max(box.high, 30) } } }
    }
    if (hit) { this.choose(hit.boat); return this.push(Math.hypot(hit.from.x, hit.from.z) < 0.3 ? undefined : hit.from) }
    const { camera } = this, way = v.set(x / this.width * 2 - 1, 1 - y / this.height * 2, 0.5).unproject(camera).sub(camera.position)
    if (way.y >= 0) return
    const far = -camera.position.y / way.y, px = camera.position.x + way.x * far, pz = camera.position.z + way.z * far
    if (out(px, pz) < 1) { this.puddle.ring(px, pz, 0.6); this.sound?.plink(false) }
  }
  /** Sends the chosen boat away from a place on it, or the way it points. */
  private push(from?: { x: number; z: number }) {
    const { chosen, puddle } = this, boat = chosen && this.boats.get(chosen)
    if (!boat) return
    const way = chosen.tap(from), { long, wide } = HALF[chosen.id]
    this.fleet.touch(chosen)
    this.done.taps++; this.done.since++
    this.haptics.play(FEEL); this.sound?.plink(true)
    // The ripple starts where the finger was, at the side of the hull.
    if (puddle.time - boat.rung > 0.09) {
      const a = Math.atan2(way.z, way.x) - chosen.heading, edge = Math.hypot(long * Math.cos(a), wide * Math.sin(a)) * 0.85
      boat.rung = puddle.time
      puddle.ring(chosen.x - way.x * edge, chosen.z - way.z * edge, 1)
    }
    this.hint()
  }
  private choose(boat: Afloat) {
    if (boat === this.chosen) return
    this.chosen = boat; this.follow = 0; this.done.switched = true
    this.fleet.touch(boat)
  }
  /** Goes round the boats in the order you made them. */
  private next() {
    const { boats } = this.fleet
    if (this.state !== 'playing' || boats.length < 2) return
    const boat = boats[(boats.indexOf(this.chosen!) + 1) % boats.length]!
    this.choose(boat); this.puddle.ring(boat.x, boat.z, 0.8); this.sound?.tap(); this.hint()
  }
  private float(dt: number) {
    const { fleet, puddle } = this
    this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP
      // The boats keep off the sheet.
      fleet.step(this.making && this.spot)
      for (const [{ id, x, z, heading, speed }, boat] of this.boats) {
        boat.gone += speed * STEP
        if (boat.gone < WAKE) continue
        boat.gone = 0
        if (speed > 0.07) { const back = HALF[id].long * 0.55; puddle.ring(x - Math.cos(heading) * back, z - Math.sin(heading) * back, 0.06 + 0.3 * Math.min(1, speed / 0.7)) }
      }
    }
    for (const { x, z, strength } of fleet.read()) { puddle.ring(x, z, clamp(strength, 0.2, 0.8)); this.sound?.bump(strength) }
  }

  // Everything around the game

  /** `travel` is how many seconds the camera takes to get there. */
  private go(state: State, travel = 0) {
    this.state = state; this.root.dataset.state = state
    if (travel && this.shot) { this.from = { ...this.shot, eye: this.shot.eye.clone(), at: this.shot.at.clone() }; this.moving = 0; this.travel = travel }
    this.quiet = 0; this.root.classList.remove('quiet')
    byId('next').hidden = this.fleet.boats.length < 2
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
    const { coarse, done: { taps, since, switched }, fleet: { boats } } = this, tap = coarse ? 'Tap' : 'Click'
    let text = ''
    if (this.state !== 'playing') { /* None. */ } else if (!taps) text = coarse ? 'Tap the boat' : 'Click the boat, or use the arrow keys'
    else if (taps < 3) text = `It goes away from ${coarse ? 'your finger' : 'where you click'}`
    else if (boats.length < 2 && since < 7) text = coarse ? 'Tap + to fold another boat' : 'Press N to fold another boat'
    else if (boats.length > 1 && !switched && since < 7) text = `${tap} another boat to switch to it${coarse ? '' : ', or press E'}`
    const hint = byId('hint')
    if (text && hint.textContent !== text) hint.textContent = text
    hint.classList.toggle('off', !text)
  }

  /** The part of the screen that's free for the sheet. */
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
    if (this.state !== 'making') this.pace(ms) // It would show, on a still screen.
    // Everything comes to a stop for the paper, and starts again with the folding.
    const still = this.state === 'making', flow = still ? dt * this.wet : dt
    this.puddle.wet = this.wet = clamp(this.wet + (still ? -dt : dt) / BACK, 0, 1)
    this.puddle.time += flow
    if (this.state === 'folding') this.folds(dt)
    this.float(flow)
    this.quiet += dt
    this.root.classList.toggle('quiet', this.state === 'playing' && this.quiet > QUIET)
    this.sound?.update(still ? 0 : Math.max(0, ...this.fleet.boats.map(b => b.speed)))
    this.draw(dt)
    if (this.stats) {
      const { triangles, calls } = this.renderer.info.render
      this.stats.textContent = `${(1000 / ms).toFixed(0)} fps  ${this.renderer.domElement.width}×${this.renderer.domElement.height}  ${(triangles / 1000).toFixed(1)}k tris  ${calls} calls\n${this.fleet.boats.map(b => `${b.id} ${b.x.toFixed(2)}, ${b.z.toFixed(2)}  ${b.speed.toFixed(2)} m/s`).join('\n')}`
    }
  }

  private draw(dt: number) {
    const { camera, chosen, look, making, spot, puddle: { time } } = this, rock = this.calm ? 0.35 : 1
    if (this.pictured !== this.paper) {
      this.pictured = this.paper
      const pictures = portraits(this.renderer, this.paper), images = this.root.querySelectorAll<HTMLImageElement>('.designs img')
      BOAT_IDS.forEach((id, i) => { images[i]!.src = pictures[id] })
    }
    if (making) {
      // It lies on the water, lifts a little as it folds, and is set down again.
      const t = this.folded / FOLD
      making.root.position.set(spot.x, 0.014 * (1 - t) + 0.05 * smooth(0, 0.4, t) * smooth(1, 0.7, t), spot.z)
      making.root.rotation.y = -HEADING * smooth(0.4, 1, t)
      making.reflect()
    }
    for (const [boat, { view, born }] of this.boats) {
      const at = boat.between(this.accumulator / STEP), age = time - born
      at.leanX = (at.leanX + 0.012 * Math.sin(age * 1.4)) * rock; at.leanZ = (at.leanZ + 0.016 * Math.sin(age * 1.1)) * rock
      view.float(at, 0.0016 * Math.sin(age * 1.9))
      if (boat !== chosen || this.state !== 'playing') continue
      this.follow = Math.min(4.2, this.follow + 3.5 * dt)
      look.x += (at.x - look.x) * ease(this.follow, dt); look.z += (at.z - look.z) * ease(this.follow, dt)
    }
    // A soggy boat goes down by its end.
    for (const s of this.sinking) {
      const t = (s.time += dt) / SINK
      s.view.float({ ...s.at, leanX: Math.cos(s.at.heading) * t * 0.5, leanZ: Math.sin(s.at.heading) * t * 0.5 }, -0.19 * t * t)
      if (t >= 1) s.view.dispose()
    }
    this.sinking = this.sinking.filter(s => s.time < SINK)

    const target = this.state === 'making' ? this.above() : this.beside()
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
  /** Straight above the sheet, so that it fits the free space with some water around it. */
  private above(): Shot {
    const { free, spot } = this, fov = 34, each = Math.max(0.297 * 1.24 / free.high, 0.21 * 1.24 / free.wide, 0.3 / 640), at = new Vector3(spot.x, 0, spot.z)
    return { eye: new Vector3(0, 1, 0.001).setLength(each * this.height / 2 / Math.tan(fov * Math.PI / 360)).add(at), at, fov, dx: free.x + free.wide / 2 - this.width / 2, dy: free.y + free.high / 2 - this.height / 2 }
  }
  /** Always from the same side, a little above the water, with the boat below the middle so that the school shows behind it. */
  private beside(): Shot {
    const { width, height, look } = this, tall = smooth(1, 0.6, width / height), fov = 40 + tall * 8, long = clamp(Math.min(width, height) * 0.29, 96, 210), back = 0.2 / long * height / (2 * Math.tan(fov * Math.PI / 360)), tilt = 0.4 - tall * 0.05
    return { eye: new Vector3(look.x, look.y + Math.sin(tilt) * back, look.z + Math.cos(tilt) * back), at: look.clone(), fov, dx: 0, dy: height * (0.14 + tall * 0.07) }
  }

  dispose() {
    this.controller.abort(); this.renderer.setAnimationLoop(null)
    this.input.dispose(); this.sound?.dispose(); void this.lock?.release(); this.stats?.remove(); this.making?.dispose(); this.renderer.dispose()
    for (const { view } of [...this.boats.values(), ...this.sinking]) view.dispose()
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
