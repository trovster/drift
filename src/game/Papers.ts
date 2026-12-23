import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { mulberry32 } from '../sim/Noise.ts'

/** A sheet of A4, in millimetres. */
const WIDE = 210
const LONG = 297
/** Pixels for each millimetre of paper. */
const DOTS = 5
type Pen = CanvasRenderingContext2D

const WHITE = '#fbf9f2'
/** `ink` is the colour in the chooser, where it has one. */
export const PAPERS = {
  lined: { name: 'Lined' }, graph: { name: 'Graph' }, news: { name: 'Newspaper' },
  red: { name: 'Red', ink: '#e4573f' }, orange: { name: 'Orange', ink: '#f39a3b' }, yellow: { name: 'Yellow', ink: '#f6cf4c' },
  green: { name: 'Green', ink: '#5fb87d' }, blue: { name: 'Blue', ink: '#58a9dd' }, pink: { name: 'Pink', ink: '#ee8fae' },
} satisfies Record<string, { name: string; ink?: string }>
export type PaperId = keyof typeof PAPERS
export const PAPER_IDS = Object.keys(PAPERS) as PaperId[]

function line(pen: Pen, x0: number, y0: number, x1: number, y1: number, colour: string, width: number) {
  pen.strokeStyle = colour; pen.lineWidth = width
  pen.beginPath(); pen.moveTo(x0, y0); pen.lineTo(x1, y1); pen.stroke()
}
function lined(pen: Pen) {
  for (let y = 32; y < LONG - 6; y += 8) line(pen, 0, y, WIDE, y, '#9cc4e4', 0.4)
  line(pen, 26, 0, 26, LONG, '#ec8d8d', 0.5)
  pen.fillStyle = '#c9c4b6'
  for (const y of [40, 148.5, 257]) { pen.beginPath(); pen.arc(11, y, 3, 0, 7); pen.fill() }
}
function graph(pen: Pen) {
  for (let i = 0; i * 5 <= LONG; i++) {
    const strong = i % 10 === 0, colour = strong ? '#7fbf9c' : '#b9dcc8', width = strong ? 0.45 : 0.28
    line(pen, 0, i * 5 + 1, WIDE, i * 5 + 1, colour, width)
    if (i * 5 <= WIDE) line(pen, i * 5, 0, i * 5, LONG, colour, width)
  }
}

const STORIES = [
  'Witnesses by the hopscotch described a small, dignified launch on Tuesday, followed by a slow left turn and then, after some thought, another one.',
  'It was a good breeze and we had no plans, said a spokesperson for the boat, which began the day as a spelling test. It got seven out of ten.',
  'Experts advise a gentle finger and somewhere to be later on. Tap one side, they explain, and it goes to the other. Nobody has found out why this is so pleasing.',
  'The puddle by the kitchen door is now thought to be the largest since records began, which was in March. It has been given a name, but the name is not suitable.',
  'A tennis ball seen near the drainpipe has still not been claimed. It is said to be enjoying the weather.',
  'Outlook: wet, then wet, with ripples spreading from the middle. Indoor play on Thursday. Bring a coat.',
]
function news(pen: Pen, page: number) {
  const serif = 'Georgia, "Times New Roman", serif', ink = '#3d3a36', random = mulberry32(page + 4)
  const text = (words: string, x: number, y: number, size: number, style = '') => { pen.font = `${style} ${size}px ${serif}`; pen.fillText(words, x, y) }
  /** Fills a column with stories, and returns nothing: it stops at the bottom. */
  const column = (x: number, top: number, bottom: number, width: number) => {
    pen.font = `2.5px ${serif}`; pen.textAlign = 'left'
    let y = top
    while (y < bottom) {
      const words = STORIES[Math.floor(random() * STORIES.length)]!.split(' ')
      let row = '  '
      for (const word of words) {
        if (pen.measureText(row + word).width > width) { if (y < bottom) pen.fillText(row, x, y); y += 3.3; row = '' }
        row += word + ' '
      }
      if (y < bottom) pen.fillText(row, x, y)
      y += 3.3
    }
  }
  pen.fillStyle = ink; pen.textAlign = 'center'
  const [title, headline, second] = page
    ? ['Shipping', 'Paper boat still afloat', 'Captain “not needed,” says boat']
    : ['The Daily Drip', 'Puddle gets bigger', '“We could sail on it,” says pupil']
  text(title, WIDE / 2, 22, page ? 15 : 19, 'bold')
  line(pen, 10, 27, WIDE - 10, 27, ink, 0.6); line(pen, 10, 33, WIDE - 10, 33, ink, 0.3)
  text('Wet play edition  ·  Free to anyone who can float it', WIDE / 2, 31.3, 2.8, 'italic')
  text(headline, WIDE / 2, 50, 15, 'bold')
  text(second, WIDE / 2, 59, 6, 'italic')
  // A picture made of dots: a paper boat and its ripples.
  const left = page ? 78 : 10, right = left + 122, top = 66, bottom = 146
  for (let y = top; y < bottom; y += 1.5) for (let x = left + (Math.round(y / 1.5) % 2) * 0.75; x < right; x += 1.5) {
    const u = x - left - 61, v = y - top - 44, a = Math.abs(u), hull = v > -8 + (24 - a) * 0.28 && v < 12 && a < 34 - v * 0.9, sail = v > -32 && v < 2 && a < (v + 32) * 0.55, far = Math.hypot(u, (v - 14) * 3)
    const tone = hull ? 0.95 : sail ? (u < 0 ? 0.7 : 0.4) : v < 6 ? 0.1 + (v + 44) * 0.002 : far > 36 && far % 13 < 4 ? 0.06 : 0.42
    pen.beginPath(); pen.arc(x, y, 0.82 * Math.sqrt(Math.min(1, tone)), 0, 7); pen.fill()
  }
  const beside = page ? 10 : 138
  column(beside, 69, 146, 60)
  for (let i = 0; i < 3; i++) column(10 + i * 65, 156, 218, 60)
  line(pen, 10, 222, WIDE - 10, 222, ink, 0.4)
  pen.textAlign = 'left'
  text(page ? 'Tides: about an inch' : 'Weather: more of the same', 10, 231, 7.5, 'bold')
  for (let i = 0; i < 3; i++) column(10 + i * 65, 238, 290, 60)
}

/** Draws one side of a sheet, with its top edge at the top. */
function draw(id: PaperId, back: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE * DOTS; canvas.height = LONG * DOTS
  const pen = canvas.getContext('2d')!, paper = PAPERS[id]
  pen.scale(DOTS, DOTS)
  pen.fillStyle = id === 'news' ? '#e6e0d2' : 'ink' in paper && !back ? paper.ink : WHITE
  pen.fillRect(0, 0, WIDE, LONG)
  if (id === 'lined') lined(pen)
  if (id === 'graph') graph(pen)
  if (id === 'news') news(pen, back ? 1 : 0)
  // Faint fibres, so that plain paper isn't flat colour.
  const random = mulberry32(back ? 5 : 6)
  for (let i = 0; i < 2600; i++) {
    const x = random() * WIDE, y = random() * LONG, a = random() * 7, l = 0.5 + random() * 2
    line(pen, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, random() < 0.5 ? 'rgb(255 255 255 / 0.16)' : 'rgb(70 50 20 / 0.05)', 0.22)
  }
  return canvas
}

const drawn = new Map<string, HTMLCanvasElement>()
export function sheet(id: PaperId, back = false) {
  const key = id + back
  if (!drawn.has(key)) drawn.set(key, draw(id, back))
  return drawn.get(key)!
}
export function texture(id: PaperId, back: boolean) {
  const map = new CanvasTexture(sheet(id, back))
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  // Turned over, left is right.
  if (back) { map.wrapS = RepeatWrapping; map.repeat.x = -1; map.offset.x = 1 }
  return map
}
