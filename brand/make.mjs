// Draws public/assets/ui/logo.svg and brand/icon.svg from the same boat and ripples: node brand/make.mjs
import { writeFileSync } from 'node:fs'
const CREAM = '#fff8e8', PAGE = '#256577'
const line = (...p) => 'M' + p.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join('L')
/** Moves, scales and turns a drawing's points. */
const at = (x, y, k = 1, turn = 0) => (...p) => p.map(([a, b]) => [x + (a * Math.cos(turn) - b * Math.sin(turn)) * k, y + (a * Math.sin(turn) + b * Math.cos(turn)) * k])
// Letters folded out of one long strip, on a grid from 0 to 1, as in Whoosh and Crumple Zone.
const LETTERS = {
  D: [70, [[0, 0], [0.66, 0], [1, 0.3], [1, 0.7], [0.66, 1], [0, 1], [0, 0]]],
  R: [66, [[0, 1], [0, 0], [0.7, 0], [1, 0.26], [0.7, 0.54], [0, 0.54]], [[0.46, 0.54], [1, 1]]],
  I: [0, [[0, 0], [0, 1]]],
  F: [56, [[1, 0], [0, 0], [0, 1]], [[0, 0.5], [0.82, 0.5]]],
  T: [72, [[0, 0], [1, 0]], [[0.5, 0], [0.5, 1]]],
}
/** A word that fills a width exactly. */
const word = (text, x, y, wide, high, gap) => {
  const k = (wide - gap * (text.length - 1)) / [...text].reduce((n, c) => n + LETTERS[c][0], 0)
  return [...text].map(c => { const [w, ...lines] = LETTERS[c], d = lines.map(l => line(...l.map(([a, b]) => [x + a * w * k, y + b * high]))).join(''); x += w * k + gap; return d }).join('')
}
/** A paper boat, 200 wide: the hull, the peak in the middle, and the fold that runs down the front. */
const boat = place => line(...place([-100, -22], [-58, 44], [58, 44], [100, -22], [0, 6], [-100, -22])) + line(...place([-48, -8], [0, -78], [48, -8])) + line(...place([0, -78], [0, 6]))
/** Half a ring of water, seen from the side. */
const ring = (x, y, wide, high) => `M${x - wide} ${y}C${x - wide * 0.55} ${y + high} ${x + wide * 0.55} ${y + high} ${x + wide} ${y}`
const WIDE = 760, HIGH = 330
const letters = word('DRIFT', 22, 190, 716, 118, 48)
const mark = boat(at(628, 86, 0.94, -0.07)) + ring(626, 142, 58, 18)
// The way it came: over the ripples.
const trail = 'M36 122C76 90 116 90 156 122S236 154 276 122S356 90 396 122S460 146 498 118'
const icon = boat(at(256, 232, 1.95, -0.06)) + ring(256, 366, 176, 44) + ring(256, 424, 104, 28)
writeFileSync(new URL('../public/assets/ui/logo.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${HIGH}" width="${WIDE}" height="${HIGH}"><g fill="none" stroke="${CREAM}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"><path d="${letters}"/><path stroke-width="8" d="${mark}"/><path d="${trail}" stroke-dasharray="1 24"/></g></svg>\n`)
writeFileSync(new URL('icon.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="${PAGE}" d="M0 0h512v512H0z"/><path fill="none" stroke="${CREAM}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" d="${icon}"/></svg>\n`)
