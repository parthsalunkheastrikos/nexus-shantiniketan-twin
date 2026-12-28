// usage: node record-security.mjs section...  (security and operations film)   Records the real app through CDP screencast into clips/<scene>/ (frames + times.json).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { open, BASE } from './lib.mjs'
const TOOLS = 'C:/Users/parth/OneDrive/Desktop/Astrikos AI/Nexus Mall/tools/demo'

const CURSOR = `(() => { const add = () => { if (document.getElementById('demo-cur')) return; const d = document.createElement('div'); d.id = 'demo-cur'; d.popover = 'manual';
  d.style.cssText = 'position:fixed;left:0;top:0;margin:0;padding:0;border:0;background:transparent;width:32px;height:32px;overflow:visible;pointer-events:none;inset:auto;z-index:2147483647';
  d.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 2.5 19.5 13h-7l-3.6 7z" fill="#fff" stroke="#1d1420" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(d); try { d.showPopover() } catch {} 
  const put = (e) => { d.style.left = e.clientX - 6 + 'px'; d.style.top = e.clientY - 3 + 'px' };
  addEventListener('pointermove', put, true); addEventListener('mousemove', put, true) };
  window.__cursorTop = () => { add(); const d = document.getElementById('demo-cur'); try { d.hidePopover(); d.showPopover() } catch {} };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', add); else add() })()`

const s = await open()
const { page, go, post, boot } = s
await s.context.addInitScript(CURSOR)
const cdp = await s.context.newCDPSession(page)
let frames = null, dir = '', marks = {}, t0 = 0
cdp.on('Page.screencastFrame', (f) => {
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
  if (!frames) return
  const name = `${String(frames.length).padStart(6, '0')}.jpg`
  writeFileSync(`${dir}/${name}`, Buffer.from(f.data, 'base64'))
  frames.push([name, f.metadata.timestamp])
})
async function start(scene) {
  dir = `clips/${scene}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
  frames = []; marks = {}; t0 = Date.now() / 1000
  await page.evaluate(() => window.__cursorTop())
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 })
}
const mark = (k) => { marks[k] = Date.now() / 1000 - t0; console.log(k, marks[k].toFixed(1)) }
async function stop() {
  await cdp.send('Page.stopScreencast')
  const end = Date.now() / 1000
  writeFileSync(`${dir}/times.json`, JSON.stringify({ t0, end, marks, frames }))
  console.log(dir, frames.length, 'frames', (end - t0).toFixed(1), 's', (frames.length / (end - t0)).toFixed(1), 'fps')
  frames = null
}
const wait = (sec) => page.waitForTimeout(sec * 1000)
let at = [960, 700]
async function move(x, y, sec = 0.8) {
  const [ax, ay] = at, n = Math.max(2, Math.round(sec * 40)), began = Date.now()
  for (let i = 1; i <= n; i++) {
    const k = i / n, e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
    await page.mouse.move(ax + (x - ax) * e, ay + (y - ay) * e)
    const late = began + (i * sec * 1000) / n - Date.now(); if (late > 0) await page.waitForTimeout(late)
  }
  at = [x, y]
}
async function click(loc, sec = 0.8) {
  const l = typeof loc === 'string' ? page.locator(loc) : loc
  await l.first().waitFor({ timeout: 20000 }); await l.first().scrollIntoViewIfNeeded()
  const b = await l.first().boundingBox(); await move(b.x + b.width / 2, b.y + b.height / 2, sec); await wait(0.15)
  await page.mouse.down(); await page.mouse.up(); await wait(0.25)
}
const button = (name) => page.getByRole('button', { name, exact: true })
async function drag(x1, y1, x2, y2, sec) { await move(x1, y1, 0.6); await page.mouse.down(); await move(x2, y2, sec); await page.mouse.up() }
async function ready(q = '/', settle = 3) { await boot(q); await post('/api/sim/reset'); await wait(settle) }


// Each shot is timed to the words spoken over it: seconds = that sentence's share of the section's narration.
const NAR = JSON.parse(readFileSync(TOOLS + '/narration-security.json', 'utf8'))
const AUDIO = TOOLS + '/../../docs/demo/audio-security'
function beats(id) {
  const wav = readFileSync(`${AUDIO}/${id}.wav`), sec = (wav.length - 44) / 48000
  const s = NAR.find((x) => x.id === id).text.split(/(?<=\.)\s+/), all = s.reduce((a, b) => a + b.length, 0)
  const d = s.map((x) => (sec * x.length) / all)
  d[0] += 0.6; d[d.length - 1] += 0.9
  return d
}
const plan = existsSync('plan.json') ? JSON.parse(readFileSync('plan.json', 'utf8')) : {}
let section = ''
async function shot(name, dur, act = async () => {}) {
  const clip = `${section}-${name}`
  await start(clip); const t = Date.now()
  await act()
  const left = dur - (Date.now() - t) / 1000
  if (left > 0) await wait(left); else console.log('over', clip, (-left).toFixed(1))
  const real = (Date.now() - t) / 1000
  await stop(); plan[section].push({ clip, dur: Math.max(dur, real) })
}
const tab = (name) => page.getByRole('tab', { name })
const openStep = () => page.locator('aside').getByRole('button', { name: /^(Mark as done|Approve)$/ })
async function steps(n, sec = 0.5) { for (let i = 0; i < n; i++) { if (!(await openStep().count())) return; await click(openStep(), sec) } }
const trigger = (id) => post(`/api/scenarios/${id}/trigger`, { autoJump: true }).then((r) => r.incident)
const view = async (q, sec = 3) => { await go('/?view=level&level=RF', 100); await go(q, sec * 1000); await page.evaluate(() => window.__cursorTop()) }
const reset = async (q = '/?view=level&level=UG&mode=video', sec = 5) => { if (page.url() === 'about:blank') await boot('/'); await view('/?view=level&level=UG', 1); await post('/api/sim/reset'); await wait(2); await view(q, sec - 2) }
async function wall(n) { await view('/?view=level&level=UG&mode=video', 2); await button('Open the video wall').click(); await wait(1); await button(`${n} × ${n}`).click(); await page.evaluate(() => window.__cursorTop()); await wait(6) }
const testRow = (name) => page.locator('aside li', { hasText: name }).getByRole('button', { name: 'Test' })

const SECTIONS = {
  async s1(d) {
    await ready(); await move(1500, 800, 0.2)
    await shot('outside', d[0] + d[1], async () => { await wait(0.8); await drag(1150, 620, 800, 640, d[0] + d[1] - 2) })
    await reset()
    await shot('panel', d[2] + d[3], async () => { await wait(0.6); await move(1700, 330, 1); await wait(1.5); await move(1700, 560, 2); await wait(1); await page.mouse.wheel(0, 330); await wait(2); await move(1700, 760, 1.5) })
  },
  async s2(d) {
    await reset()
    await shot('bag', d[0] + d[1], async () => { await wait(0.5); await click(testRow('Unattended object'), 0.8) })
    await shot('how', d[2], async () => { await click(tab('How'), 0.6) })
    await shot('approve', d[3], async () => { await click(tab('Tackle'), 0.5); await steps(2, 0.6) })
  },
  async s3(d) {
    await reset()
    const i = await trigger('after-hours-intrusion'); await wait(3); await wall(2)
    await shot('intrusion', d[0] + d[1] * 0.45, async () => { await move(1400, 700, 1) })
    await button('Close the wall').click(); await view(`/?view=level&level=LG&mode=video&incident=${i.id}`, 3); await tab('Tackle').click(); await wait(0.6)
    await shot('lock', d[1] * 0.55, async () => { await steps(2, 0.5) })
    await reset()
    await trigger('slip-fall'); await wait(8)
    await shot('fall', d[2] + d[3] * 0.4, async () => { await move(1600, 420, 1.5) })
    await click(tab('Tackle'), 0.2)
    await shot('stop', d[3] * 0.6, async () => { await steps(2, 0.45) })
  },
  async s4(d) {
    await reset()
    const c = await trigger('atrium-crowding'); await wait(3); await view(`/?view=level&level=LG&mode=crowd&incident=${c.id}`, 8)
    await shot('crowd', d[0], async () => { await move(1650, 450, 1.5) })
    await reset()
    await trigger('entrance-loitering'); await wait(8)
    await shot('loiter', d[1], async () => { await wait(1); await click(tab('How'), 0.8) })
    await reset()
    await trigger('camera-tampered'); await wait(3); await wall(3)
    await shot('tamper', d[2], async () => { await move(1200, 400, 1.5) })
    await button('Close the wall').click()
  },
  async s5(d) {
    await reset()
    await wall(4)
    await shot('wall', d[0], async () => { await move(1000, 500, 1.5) })
    await button('Close the wall').click(); await wait(1.5)
    const sel = page.locator('aside select').first(); await sel.scrollIntoViewIfNeeded(); await wait(0.5)
    await shot('search', d[1] + d[2], async () => {
      for (const [i, v] of [[0, 'red'], [2, 'backpack']]) { const s = page.locator('aside select').nth(i), b = await s.boundingBox(); await move(b.x + b.width / 2, b.y + b.height / 2, 0.5); const opts = await s.locator('option').allTextContents(); await s.selectOption({ label: opts.find((o) => o.toLowerCase().includes(v)) ?? opts[1] }); await wait(0.3) }
      await click(button('Search 517 cameras'), 0.6)
    })
  },
  async s6(d) {
    await reset('/?view=level&level=LG&mode=energy', 5)
    await shot('fail', d[0] + d[1], async () => { await wait(1.5); await click(button('Test: utility power failure'), 0.9) })
    await shot('dg', d[2], async () => { await move(1650, 260, 1) })
    await click(tab('Tackle'), 0.3); await steps(1, 0.3)
    await shot('shed', d[3], async () => { await click(openStep(), 0.7) })
    await button('Close').first().click().catch(() => page.locator('aside button[aria-label*="Close"]').first().click()); await wait(1); await click(button('Lighting'), 0.2); await wait(1.5)
    await shot('dim', d[4], async () => { await move(1700, 600, 1.5) })
    await click(button('Power and DG'), 0.2); await wait(1); await click(button('Open the power incident'), 0.2); await wait(1.5); await tab('Tackle').click(); await wait(0.5)
    await shot('second', d[5] * 0.45, async () => { await steps(2, 0.5) })
    await page.locator('aside button[aria-label*="Close"]').first().click(); await wait(2.5)
    await shot('share', d[5] * 0.55, async () => { await move(1700, 520, 1) })
    await click(button('Open the power incident'), 0.2); await wait(1); await tab('Tackle').click(); await wait(0.5)
    await shot('restore', d[6], async () => { await steps(1, 0.6) })
  },
  async s7(d) {
    await reset('/?view=level&level=UG&mode=energy', 5)
    await click(button('Lighting'), 0.2); await wait(2)
    await shot('light', d[0], async () => { await click(button('Dim all floors to 70%'), 0.8); await wait(0.6); await click(button('Approve as facility manager'), 0.8) })
    await click(button('Air, water, lifts'), 0.2); await wait(2)
    await shot('plant', d[1] + d[2], async () => { await move(1700, 300, 1.5); await wait(1); await move(1700, 600, 3); await page.mouse.wheel(0, 400); await wait(1.5); await move(1700, 800, 2) })
    await page.mouse.wheel(0, -2000); await click(button('Energy'), 0.2); await wait(2)
    await shot('energy', d[3], async () => { await move(1700, 500, 1); await page.mouse.wheel(0, 350); await wait(1.5); await move(1700, 700, 1) })
  },
  async s8(d) {
    await ready()
    const i = await trigger('unattended-bag')
    for (const [action, role] of [['complete', 'cctv-operator'], ['approve', 'security-lead']]) await post(`/api/incidents/${i.id}/actions`, { action, role })
    await page.goto(BASE + '/staff?role=guard', { waitUntil: 'networkidle' }); await page.evaluate(() => { document.body.style.zoom = '1.35' }); await wait(3)
    await shot('staff', d[0], async () => { await move(1100, 500, 1); await wait(1); for (let k = 0; k < 24; k++) { await page.mouse.wheel(0, 30); await wait(0.08) } })
    await page.goto(BASE + '/?view=level&level=UG&mode=video', { waitUntil: 'networkidle' }); await wait(8)
    await click(button('Rules'), 0.2); await wait(1.5)
    await shot('rules', d[1], async () => { await move(1700, 400, 1); await page.mouse.wheel(0, 500); await wait(1) })
    await ready()
    await shot('close', d[2] + d[3], async () => { await drag(820, 640, 1120, 640, d[2] + d[3] - 2) })
  },
}
for (const name of process.argv.slice(2)) {
  console.log('--', name); section = name; plan[name] = []
  try { await SECTIONS[name](beats(name)) } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); if (frames) await stop() }
  writeFileSync('plan.json', JSON.stringify(plan))
}
console.log([...s.errs].join('\n')); await s.browser.close()
