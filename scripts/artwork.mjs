// Remakes the icons and the social card: npm run artwork. See docs/artwork.md.
// It starts its own dev server, and needs Playwright's headless Chromium, or Chrome (or set CHROME_BIN).
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const ROOT = resolve(import.meta.dirname, '..')
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
const work = mkdtempSync(join(tmpdir(), 'artwork-')), portFile = join(work, 'chrome/DevToolsActivePort')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const read = file => readFileSync(join(ROOT, file), 'utf8')
const dataUrl = (type, text) => `data:${type};base64,${Buffer.from(text).toString('base64')}`

// No reloading: the page must hold still even if someone is editing the game.
const server = await createServer({ root: ROOT, cacheDir: join(work, 'vite'), logLevel: 'error', server: { host: '127.0.0.1', port: 5390, hmr: false, watch: null } })
let chrome
try {
  await server.listen()
  const URL_ = server.resolvedUrls.local[0]
  chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'chrome')}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
  for (let t = 0; !existsSync(portFile) || !readFileSync(portFile, 'utf8').includes('\n'); t++) {
    if (t > 100) throw new Error('Chrome did not start')
    await sleep(100)
  }
  const target = (await (await fetch(`http://127.0.0.1:${readFileSync(portFile, 'utf8').split('\n')[0]}/json/list`)).json()).find(t => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data), call = pending.get(msg.id)
    if (!call) return
    pending.delete(msg.id); msg.error ? call.rej(new Error(msg.error.message)) : call.res(msg.result)
  }
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const open = async (url, width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url })
    await sleep(500)
  }
  const save = (file, base64) => {
    const bytes = Buffer.from(base64, 'base64')
    mkdirSync(join(ROOT, file, '..'), { recursive: true }); writeFileSync(join(ROOT, file), bytes)
    console.log(`${file}  ${Math.round(bytes.length / 1024)} KB`)
  }
  const shot = async (options = {}) => (await send('Page.captureScreenshot', { format: 'png', ...options })).data
  await send('Page.enable')

  // 1. Icons, square and full-bleed: iOS and Android cut their own corners.
  const icon = dataUrl('image/svg+xml', read('brand/icon.svg'))
  for (const [name, size] of [['favicon-32', 32], ['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) {
    await open(dataUrl('text/html', `<body style="margin:0"><img src="${icon}" style="display:block;width:100vw">`), size, size)
    save(`public/assets/ui/${name}.png`, await shot())
  }

  // 2. The social card: brand/card.js draws the scene, and brand/card.html puts the logo and tagline over it.
  await open(`${URL_}brand/card.html`, 1200, 630)
  for (let t = 0; !(await run('window.ready')); t++) {
    if (t > 300) throw new Error('The card did not load')
    await sleep(100)
  }
  save('public/assets/img/og-image.jpg', await shot({ format: 'jpeg', quality: 88 }))
  ws.close()
} finally {
  chrome?.kill('SIGKILL')
  await server.close()
  rmSync(work, { recursive: true, force: true, maxRetries: 4 })
}
