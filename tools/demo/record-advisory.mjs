// Films the advice, tenant and parking features frame by frame, so that a machine without a GPU does not stutter.
// usage, from the repo root, with the server on port 4180 after `npm run build:local`:
//   node tools/demo/record-advisory.mjs            (needs Playwright: NODE_PATH=$(npm root -g))
// Writes docs/demo/work-advisory/<scene>/ (frames) and plan.json. Speech lengths come from docs/demo/audio-advisory.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const WORK = join(ROOT, 'docs/demo/work-advisory')
const AUDIO = join(ROOT, 'docs/demo/audio-advisory')
const BASE = 'http://127.0.0.1:4180'
const FPS = 30

const CURSOR = `(() => { const add = () => { if (document.getElementById('demo-cur')) return; const d = document.createElement('div'); d.id = 'demo-cur'; d.popover = 'manual';
  d.style.cssText = 'position:fixed;left:0;top:0;margin:0;padding:0;border:0;background:transparent;width:32px;height:32px;overflow:visible;pointer-events:none;inset:auto;z-index:2147483647';
  d.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 2.5 19.5 13h-7l-3.6 7z" fill="#fff" stroke="#1d1420" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(d); try { d.showPopover() } catch {}
  const put = (e) => { d.style.left = e.clientX - 6 + 'px'; d.style.top = e.clientY - 3 + 'px' };
  addEventListener('pointermove', put, true); addEventListener('mousemove', put, true) };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', add); else add() })()`

// Software 3D takes seconds a picture. The scene is left to settle, then its drawing loop is held while the panels are filmed.
const FREEZE = `(() => { const raf = window.requestAnimationFrame.bind(window); let held = []
  window.requestAnimationFrame = (cb) => { if (window.__freeze) { held.push(cb); return 0 } return raf(cb) }
  window.__thaw = () => { window.__freeze = false; held.splice(0).forEach(raf) } })()`

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] })
const errors = new Set()
async function screen(width, height, scale) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale })
  await context.addInitScript(() => localStorage.setItem('twin-moves-seen', '1'))
  await context.addInitScript(CURSOR)
  await context.addInitScript(FREEZE)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.add(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.add(m.text().slice(0, 300)) })
  return { page, at: [width * 0.82, height * 0.2] }
}
// The picture area is 1920 x 960; the caption band below it is added by the edit.
const wide = await screen(1536, 768, 1.25)
const pages = await screen(1280, 640, 1.5)
const phone = await screen(390, 844, 2)

let cur = pages, scene = null
const plan = []
const sleep = (sec) => cur.page.waitForTimeout(sec * 1000)

function begin(id) {
  rmSync(join(WORK, id), { recursive: true, force: true })
  mkdirSync(join(WORK, id), { recursive: true })
  const wav = readFileSync(join(AUDIO, `${id}.wav`))
  scene = { id, speech: (wav.length - 44) / 48000, frames: [], time: 0, phone: cur === phone }
  plan.push(scene)
}
/** One picture that stays for `sec` seconds. */
async function frame(sec) {
  const name = `${String(scene.frames.length).padStart(5, '0')}.jpg`
  await cur.page.screenshot({ path: join(WORK, scene.id, name), type: 'jpeg', quality: 93 })
  scene.frames.push([name, sec])
  scene.time += sec
}
const hold = (sec) => frame(sec)
/** Hold until the sentence has been spoken. */
async function finish(tail = 0.9) {
  await hold(Math.max(1, scene.speech + tail - scene.time))
  console.log(scene.id, scene.time.toFixed(1), 's, speech', scene.speech.toFixed(1), 's,', scene.frames.length, 'pictures')
}
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)
async function move(x, y, sec = 0.7) {
  const [ax, ay] = cur.at, n = Math.round(sec * FPS)
  for (let i = 1; i <= n; i++) {
    await cur.page.mouse.move(ax + (x - ax) * ease(i / n), ay + (y - ay) * ease(i / n))
    await frame(1 / FPS)
  }
  cur.at = [x, y]
}
async function point(locator, sec = 0.7, at = [0.5, 0.5]) {
  await locator.waitFor({ timeout: 30000 })
  // A button below the fold of a panel is brought into view before the pointer goes to it.
  await locator.evaluate((el) => { const r = el.getBoundingClientRect(); if (r.bottom > innerHeight || r.top < 0) el.scrollIntoView({ block: 'center' }) })
  const b = await locator.boundingBox()
  await move(b.x + b.width * at[0], b.y + b.height * at[1], sec)
}
async function click(locator, settle = 1) {
  await point(locator)
  await hold(0.25)
  await cur.page.mouse.down()
  await cur.page.mouse.up()
  await sleep(settle)
  await hold(0.2)
}
/** Scroll `box` smoothly until `target` sits `above` pixels under its top edge. */
async function scroll(box, target, sec = 1, above = 70) {
  const scroller = cur.page.locator(box).first()
  const top = await target.evaluate((el, [box, above]) => {
    const s = el.closest(box), from = s.scrollTop
    const to = Math.max(0, Math.min(s.scrollHeight - s.clientHeight, from + el.getBoundingClientRect().top - s.getBoundingClientRect().top - above))
    return [from, to]
  }, [box, above])
  const n = Math.round(sec * FPS)
  for (let i = 1; i <= n; i++) {
    await scroller.evaluate((s, y) => { s.scrollTop = y }, top[0] + (top[1] - top[0]) * ease(i / n))
    await frame(1 / FPS)
  }
}
const api = (path, body = {}) => cur.page.evaluate(([path, body]) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()), [path, body])
async function open(on, path, wait = 3) {
  cur = on
  await cur.page.goto(BASE + path, { waitUntil: 'networkidle' })
  if (path === '/' || path.startsWith('/?')) await cur.page.waitForFunction(() => document.querySelector('canvas') && !document.querySelector('.floor-rise'), null, { timeout: 120000 })
  await sleep(wait)
  await cur.page.mouse.move(...cur.at)
}

async function freeze(settle) {
  await cur.page.evaluate(() => window.__thaw())
  await sleep(settle)
  await cur.page.evaluate(() => { window.__freeze = true })
  await sleep(1)
}

const PAGE = '.scroll-thin'
const button = (name) => cur.page.getByRole('button', { name, exact: true })
const heading = (name) => cur.page.getByRole('heading', { name, exact: true })

// ---- 1. What to do ----
await open(pages, '/advice', 1)
await api('/api/sim/reset')
await open(pages, '/advice', 7)
const guard = cur.page.locator('article', { hasText: 'Walk a guard round in Lower Ground centre' })
const fuel = cur.page.locator('article', { hasText: 'Refill the day tank' })

begin('a01')
await hold(3)
await move(330, 100, 1.2)
await finish()

begin('a02')
await point(guard.locator('h3'), 1)
await hold(1.2)
await scroll(PAGE, heading('Lighting'), 1.6)
await hold(1)
await scroll(PAGE, heading('Power and plant'), 1.2)
await hold(0.8)
await scroll(PAGE, heading('Diesel generators'), 1.2)
await hold(1)
await scroll(PAGE, heading('Security'), 1.4)
await finish()

begin('a03')
await point(guard.locator('dl'), 0.8)
await hold(1)
await point(guard.locator('p', { hasText: 'Estimate:' }), 0.7)
await hold(1)
await point(guard.locator('p').first(), 0.7)
await hold(0.8)
await click(guard.getByRole('button', { name: /Approve/ }), 1.5)
await hold(1.4)
await open(pages, '/staff?role=security-lead', 2)
await point(cur.page.locator('li', { hasText: 'Walk a guard round' }).locator('h2'), 1)
await finish(1.8)

begin('a04')
await open(pages, '/advice', 3)
await fuel.evaluate((el) => el.scrollIntoView({ block: 'center' }))
await hold(0.6)
await click(fuel.getByRole('button', { name: /Approve/ }), 1.2)
await open(pages, '/staff?role=facility-manager', 2)
await click(cur.page.locator('li', { hasText: 'Refill the day tank' }).getByRole('button', { name: 'Done' }), 1.5)
await open(pages, '/advice', 3)
await fuel.evaluate((el) => el.scrollIntoView({ block: 'center' }))
await point(fuel.getByText('It worked'), 0.8)
await finish(1.6)

// ---- 2. S!a ----
await open(wide, '/', 8)
await cur.page.getByRole('button', { name: 'Ask S!a' }).click()
await freeze(8)
begin('a05')
await hold(1.2)
await click(button('What should I focus on today?'), 3)
await hold(3.4)
const box = cur.page.getByRole('textbox', { name: 'Your question' })
await click(box, 0.3)
for (const part of ['How can ', 'we save ', 'energy?']) {
  await cur.page.keyboard.type(part)
  await frame(0.25)
}
await click(button('Ask'), 3)
await finish(3.5)

// ---- 3. The report ----
await cur.page.getByRole('button', { name: 'Management' }).click()
await sleep(3)
begin('a06')
await hold(0.5)
await click(button('Today'), 2)
await scroll('aside', cur.page.locator('aside h4', { hasText: 'Recommendations' }), 1.6, 90)
await move(1360, 330, 0.7)
await finish(5)

// ---- 4. For your shop ----
await open(pages, '/tenant?unit=UG-012&tab=shop', 4)
const shop = cur.page.locator('article').first()
begin('a07')
await hold(1.5)
await point(shop.locator('h3'), 0.9)
await hold(1.2)
await point(cur.page.getByText('average of', { exact: false }), 1)
await hold(1.8)
await point(heading('Your next seven days'), 0.8)
await hold(1.4)
await scroll(PAGE, cur.page.locator('article').nth(1), 1.4, 90)
await finish()

// ---- 5. Parking, on Saturday evening with cars queueing to leave ----
await api('/api/sim/reset')
// The first minute after 19:30 with cars queueing to leave and FASTag reads among the latest six.
let found = null
for (let minute = 30; minute < 50 && !found; minute++) {
  await api('/api/sim/jump', { to: `2026-12-19T19:${minute}:00+05:30` })
  found = await cur.page.evaluate(async () => {
    const [p, a] = await Promise.all(['/api/parking', '/api/parking/anpr?limit=12'].map((u) => fetch(u).then((r) => r.json())))
    const queue = Math.max(...p.gates.map((g) => g.exitQueue)), tags = a.reads.filter((r) => r.tag === 'read').length
    return queue >= 5 && tags >= 2 ? { queue, tags } : null
  })
  console.log('parking 19:' + minute, JSON.stringify(found))
}
if (!found) throw new Error('No moment with an exit queue and FASTag reads')
console.log('parking:', JSON.stringify(found))
await api('/api/sim', { paused: true })
await open(wide, '/?view=level&level=LG&mode=parking', 10)
await freeze(6)
const section = (name) => cur.page.locator('aside h3', { hasText: name }).first()
await section('Whose data').evaluate((el) => el.scrollIntoView({ block: 'start' }))
begin('a08')
await hold(2.6)
await scroll('aside', section('FASTag and number plates read'), 1, 12)
await point(cur.page.locator('aside td', { hasText: /^FASTag$/ }).first(), 0.6)
await hold(1)
await scroll('aside', section('Entries and exits'), 1, 12)
await point(cur.page.locator('aside li', { hasText: 'Entry 2' }).locator('span.w-10'), 0.6)
await hold(1.2)
await scroll('aside', section('Over 4 hours'), 0.9, 12)
await point(cur.page.locator('aside li span.ml-auto', { hasText: ' h ' }).first(), 0.6)
await finish(1.6)

begin('a09')
await scroll('aside', section('Monthly passes'), 1.2, 12)
await move(1440, 210, 0.8)
await finish(1.4)

// ---- 6. The customer's phone ----
await open(phone, '/findcar', 3)
begin('a10')
await hold(0.6)
await click(cur.page.getByRole('textbox'), 0.3)
for (const part of ['KA 00 ', 'NX ', '1001']) {
  await cur.page.keyboard.type(part)
  await frame(0.3)
}
await click(button('Find'), 2)
await move(330, 560, 0.6)
await finish(2)

await api('/api/sim', { paused: false })
await api('/api/sim/reset')
writeFileSync(join(WORK, 'plan.json'), JSON.stringify(plan))
console.log([...errors].join('\n') || 'no console errors')
await browser.close()
