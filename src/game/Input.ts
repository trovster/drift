/** Which way each key sends the boat: across the picture, and towards you. */
const WAYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] } as Record<string, [number, number]>

export interface Actions {
  /** A finger or the mouse goes down. */
  tap(x: number, y: number): void
  /** A key pushes the boat across the picture and towards you, or the way it points. */
  push(way?: [number, number]): void
  pause(): void
  mute(): void
  photo(): void
  add(): void
  next(): void
}

/** Any number of fingers, the mouse and the keys. Everything happens as they go down. */
export class Input {
  private controller = new AbortController()
  constructor(surface: HTMLElement, act: Actions) {
    const options = { signal: this.controller.signal }, once = { KeyP: act.pause, Escape: act.pause, KeyM: act.mute, KeyC: act.photo, KeyN: act.add, KeyE: act.next } as Record<string, () => void>
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (once[e.code]) { if (!e.repeat) once[e.code]!() }
      // The arrows and the space bar already work the choices and whichever button has the focus.
      else if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) && (WAYS[e.code] || e.code === 'Space')) { e.preventDefault(); if (!e.repeat) act.push(WAYS[e.code]) }
    }, options)
    surface.addEventListener('pointerdown', e => { if (!e.button) act.tap(e.clientX, e.clientY) }, options)
    surface.addEventListener('contextmenu', e => e.preventDefault(), options)
    // iPad Safari ignores user-scalable=no.
    for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, e => e.preventDefault(), { ...options, passive: false })
  }
  dispose() { this.controller.abort() }
}
