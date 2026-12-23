import { clamp, lerp } from '../sim/Noise.ts'

const KEY = 'drift:muted'
const LOUD = 1.1
export function readMuted() { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export function saveMuted(muted: boolean) { try { localStorage.setItem(KEY, muted ? '1' : '0') } catch { /* Storage may be disabled. */ } }

const between = (a: number, b: number) => a + Math.random() * (b - a)
/** A burst of filtered noise: how loud, how long, and the pitch it slides between. */
interface Burst { level: number; long: number; from: number; to?: number; q?: number; after?: number; attack?: number; type?: BiquadFilterType; dry?: boolean }

/** Notes that sound well in any order, in Hz. */
const NOTES = [392, 440, 523, 587, 659, 784, 880]

/** Rain, paper and water, all synthesised. There are no recordings to download. */
export class Sound {
  readonly ctx: AudioContext
  private master: GainNode
  private dry: GainNode
  private room: ConvolverNode
  private noise: AudioBuffer
  /** The rain near you, and further off. */
  private rain: { filter: BiquadFilterNode; gain: GainNode; level: number; until: number }[]
  private note = 3
  /** When the next drip and the next lap of water are due. */
  private lap = 0
  private next = 0

  /** Create this inside the first press: iOS only lets sound start from a touch. */
  constructor(muted = false) {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : LOUD
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 6
    this.master.connect(limit).connect(ctx.destination)
    this.dry = ctx.createGain(); this.dry.connect(this.master)
    this.noise = this.makeNoise()
    // The echo off the school wall.
    this.room = ctx.createConvolver(); this.room.buffer = this.echo(0.7)
    const wet = ctx.createGain(); wet.gain.value = 0.32
    this.room.connect(wet).connect(this.master)
    this.rain = ([['lowpass', 420, 0.5, 0.085], ['bandpass', 1500, 0.4, 0.05], ['bandpass', 4200, 0.6, 0.06]] as const).map(([type, pitch, q, level], i) => ({ ...this.layer(type, pitch, q, 0.8 + i * 0.17), level, until: 0 }))
    this.next = ctx.currentTime + 2
  }

  private layer(type: BiquadFilterType, frequency: number, q: number, rate = 1) {
    const { ctx } = this, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = this.noise; source.loop = true; source.playbackRate.value = rate
    filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.dry)
    source.start(0, Math.random() * 3)
    return { filter, gain }
  }
  private makeNoise() {
    const { ctx } = this, buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), data = buffer.getChannelData(0)
    // Between white and pink: papery, without the hiss.
    let last = 0
    for (let i = 0; i < data.length; i++) { const w = Math.random() * 2 - 1; last = last * 0.86 + w * 0.32; data[i] = last * 0.75 + w * 0.12 }
    const fade = Math.floor(ctx.sampleRate / 4)
    for (let i = 0; i < fade; i++) data[data.length - fade + i] = lerp(data[data.length - fade + i]!, data[i]!, i / fade)
    return buffer
  }
  private echo(long: number) {
    const { ctx } = this, rate = ctx.sampleRate, buffer = ctx.createBuffer(2, Math.floor(rate * long), rate)
    for (let side = 0; side < 2; side++) {
      const data = buffer.getChannelData(side)
      let dull = 0
      for (let i = 0; i < data.length; i++) {
        const t = i / rate / long, soft = Math.exp(-t * 2.8)
        dull += ((Math.random() * 2 - 1) - dull) * (0.12 + 0.6 * soft) // The far end of an echo is duller.
        data[i] = dull * Math.exp(-t * 6.4) * Math.min(1, i / rate / 0.006) * 0.5
      }
      for (const [at, level] of [[0.021, 0.5], [0.037, 0.4], [0.058, 0.35], [0.094, 0.25]] as const) data[Math.floor((at * 0.75 + side * 0.003) * rate)]! += level
    }
    return buffer
  }

  private burst({ level, long, from, to = from, q = 0.8, after = 0, attack = 0.008, type = 'bandpass', dry }: Burst) {
    const { ctx } = this, t = ctx.currentTime + after, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = this.noise; filter.type = type; filter.Q.value = q
    filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + long)
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + attack); gain.gain.exponentialRampToValueAtTime(0.0008, t + long)
    source.connect(filter).connect(gain); gain.connect(this.dry)
    if (!dry) gain.connect(this.room)
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect() }
    source.start(t, Math.random() * 3); source.stop(t + long + 0.02)
  }
  private tone(from: number, to: number, long: number, level: number, after = 0, type: OscillatorType = 'sine') {
    const { ctx } = this, t = ctx.currentTime + after, osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = type; osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(to, t + long)
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + 0.006); gain.gain.exponentialRampToValueAtTime(0.0008, t + long)
    osc.connect(gain); gain.connect(this.dry); gain.connect(this.room)
    osc.onended = () => { osc.disconnect(); gain.disconnect() }
    osc.start(t); osc.stop(t + long + 0.02)
  }
  /** Lots of tiny crackles. */
  private rustle(count: number, over: number, level: number, dry = true) {
    for (let i = 0; i < count; i++) this.burst({ level: level * between(0.3, 1), long: between(0.015, 0.06), from: between(1800, 6500), q: 1.6, after: Math.random() * over, attack: 0.002, dry })
  }

  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : LOUD, this.ctx.currentTime, 0.05) }
  /** Stops the clock too, so nothing piles up while the tab is hidden or the game is paused. */
  setActive(active: boolean) { void (active ? this.ctx.resume() : this.ctx.suspend()).catch(() => {}) }

  /** A choice, or a button. */
  tap() { this.rustle(3, 0.05, 0.16) }
  /** A sheet folding itself, over some seconds. */
  fold(long: number) {
    this.rustle(Math.round(long * 26), long * 0.8, 0.2)
    for (const [after, level] of [[0.05, 0.12], [0.42, 0.2], [0.78, 0.16]] as const) this.burst({ level, long: 0.34, from: 900, to: 2600, q: 0.7, after: after * long, attack: 0.12, dry: true })
  }
  /** A fresh sheet. */
  turnOver() { this.rustle(16, 0.45, 0.16); this.burst({ level: 0.16, long: 0.5, from: 500, to: 1300, q: 0.7, attack: 0.2, dry: true }) }
  /** A finger in the water: a round plink, a little higher or lower than the last. On the boat there's a pat of paper too. */
  plink(boat: boolean) {
    this.note = clamp(this.note + (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.3 ? 2 : 1), 0, NOTES.length - 1)
    const f = NOTES[this.note]!
    this.tone(f * 0.84, f, 0.05, 0.05); this.tone(f, f * 1.02, 0.42, 0.15, 0.03); this.tone(f * 2, f * 2.03, 0.22, 0.035, 0.03)
    this.burst({ level: boat ? 0.12 : 0.18, long: 0.16, from: 1100, to: 2300, q: 1.6, attack: 0.012 })
    if (boat) { this.burst({ level: 0.3, long: 0.045, from: 1900, to: 900, q: 0.9, attack: 0.002 }); this.rustle(3, 0.05, 0.14) }
  }
  /** Setting the boat down. */
  splash() { this.burst({ level: 0.34, long: 0.5, from: 700, to: 2100, q: 0.8, attack: 0.03 }); this.tone(196, 262, 0.09, 0.16); this.plink(false) }

  /** Rain that comes and goes, drips, and water lapping at the boat. `speed` is in m/s. */
  update(speed: number) {
    const t = this.ctx.currentTime
    for (const layer of this.rain) if (t > layer.until) { layer.until = t + between(0.8, 2.4); layer.gain.gain.setTargetAtTime(layer.level * between(0.65, 1), t, 0.7) }
    if (speed > 0.06 && t > this.lap) {
      this.lap = t + between(0.26, 0.6)
      const much = clamp(speed / 0.7, 0, 1)
      this.burst({ level: 0.03 + 0.13 * much, long: between(0.16, 0.34), from: between(380, 620), to: between(700, 1100), q: 2.2, attack: 0.05 })
    }
    if (t < this.next) return
    this.next = t + between(0.25, 1.6)
    const f = between(900, 2300); this.tone(f, f * 1.35, 0.045, between(0.004, 0.016))
  }
  dispose() { void this.ctx.close() }
}
