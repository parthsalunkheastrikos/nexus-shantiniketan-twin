// usage: node record.mjs scene...   Records the real app through CDP screencast into clips/<scene>/ (frames + times.json).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { open, BASE } from './lib.mjs'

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

const SCENES = {
  async arrival() {
    await ready(); await move(1500, 800, 0.2); await start('arrival')
    await wait(1.5); await drag(1180, 620, 760, 640, 9); await wait(1); await move(1100, 700, 1)
    await wait(2); await stop()
  },
  async inside() {
    await ready(); await start('inside')
    await wait(0.5); await click(button('Exploded')); await wait(3); await drag(1100, 600, 920, 620, 2)
    await click(button('Walk')); await wait(1.5); await move(1000, 620, 0.5)
    await drag(1080, 560, 900, 550, 3); await drag(900, 550, 1100, 540, 3); await wait(1); await stop()
  },
  async store() {
    await ready('/?view=level&level=UG'); await start('store')
    await wait(0.4); await click('header button:has-text("Store, unit")', 0.9); await page.keyboard.type('Nykaa', { delay: 110 }); await wait(0.8); await page.keyboard.press('Enter')
    await wait(3.5); await move(1750, 420, 1); await wait(1.2); await move(1750, 700, 1); await wait(1.5); await stop()
  },
  async search() {
    await ready('/?view=level&level=UG&mode=video'); await start('search')
    await wait(0.5); await click(button('Open the video wall')); await page.evaluate(() => window.__cursorTop()); await wait(3.2); await click(button('4 × 4')); await wait(2.6); await click(button('Close the wall'))
    await wait(0.5)
    const sel = page.locator('aside select'); 
    for (const [i, v] of [[0, 'red'], [2, 'backpack']]) { const b = await sel.nth(i).boundingBox(); await move(b.x + b.width / 2, b.y + b.height / 2, 0.6); const opts = await sel.nth(i).locator('option').allTextContents(); await sel.nth(i).selectOption({ label: opts.find((o) => o.toLowerCase().includes(v)) ?? opts[1] }); await wait(0.5) }
    mark('search'); await click(button('Search 517 cameras')); await wait(5.5); await stop()
  },
  async hero() {
    await ready(); await go('/?view=level&level=UG', 2500); await go('/', 3000); await start('hero')
    await wait(0.5); await click(button('Demo stories')); await wait(1); mark('play'); await click(button('Play the story'))
    const seen = new Set(), t = Date.now()
    while (Date.now() - t < 190000) {
      const i = await page.evaluate(() => fetch('/api/incidents').then((r) => r.json()).then((r) => { const i = r.incidents.find((x) => x.scenarioId === 'parking-queue' && !x.archived); return i && { status: i.status, beats: (i.beats ?? []).map((b) => b.key), steps: i.steps.map((q) => q.status) } }))
      for (const k of i?.beats ?? []) if (!seen.has(k)) { seen.add(k); mark('beat_' + k) }
      if (i?.status === 'closed') break
      await wait(0.4)
    }
    mark('closed'); await wait(3)
    for (const tab of ['When', 'How', 'Tackle', 'Prevent']) { mark('tab_' + tab); await click(page.getByRole('tab', { name: tab })); await wait(4.5) }
    await move(1750, 700, 0.6); await page.mouse.wheel(0, 500); await wait(3); await stop(); await post('/api/sim', { speed: 1 })
  },
  async ask() {
    await ready('/?view=level&level=TF'); await start('ask')
    await wait(0.4); await click(button('Ask S!a')); await click('aside input', 0.6); await page.keyboard.type('Why was the food court warm on Saturday afternoon?', { delay: 45 }); await click(button('Ask'), 0.5); await wait(5); await stop()
  },
  async energy() {
    await ready('/?view=level&level=TF&mode=energy'); await start('energy')
    await wait(0.6); await click(button('Follows visitors')); await wait(2.5); await click(button('Fixed schedule')); await wait(1.5); await click(button('Follows visitors')); await wait(2); await stop()
  },
  async care() {
    await ready('/?view=level&level=UG&mode=washrooms'); await start('care')
    await wait(0.5); await move(1750, 300, 1); await wait(2.2); await stop()
  },
  async tenant() {
    await ready(); await page.goto(BASE + '/tenant?unit=UG-012&tab=footage', { waitUntil: 'networkidle' }); await page.evaluate(() => { document.body.style.zoom = '1.35' }); await wait(3); await start('tenant')
    await wait(0.6); await click('textarea', 0.8); await page.keyboard.type('A parcel was left at our shop front.', { delay: 40 }); await click(button('Send request')); await wait(2.5); mark('sent'); await stop()
    // the approval, on the command screen
    await page.goto(BASE + '/?view=level&level=UG', { waitUntil: 'networkidle' }); await wait(8)
    const id = await page.evaluate(() => fetch('/api/incidents').then((r) => r.json()).then((r) => r.incidents.find((x) => x.scenarioId === 'footage-request' && !x.archived)?.id))
    await go(`/?view=level&level=UG&incident=${id}`, 3500); await page.getByRole('tab', { name: 'Tackle' }).click(); await wait(1); await start('approve')
    await wait(0.5)
    for (let i = 0; i < 8; i++) { const b = page.locator('aside').getByRole('button', { name: /^(Mark as done|Approve)$/ }); if (!(await b.count())) break; await click(b, 0.5); await wait(0.7) }
    await wait(1.5); await stop()
    await page.goto(BASE + '/tenant?unit=UG-012&tab=footage', { waitUntil: 'networkidle' }); await page.evaluate(() => { document.body.style.zoom = '1.35' }); await wait(3); await start('shared')
    await wait(0.8); const link = button('Open the secure link'); if (await link.count()) await click(link); else console.log('NO SECURE LINK'); await wait(1.5); await click('summary', 0.6); await wait(3); await stop()
  },
  async close() {
    await ready(); await start('close')
    await move(1500, 850, 0.3); await drag(820, 640, 1120, 640, 6); await wait(2.5); await stop()
  },
}
for (const name of process.argv.slice(2)) { console.log('--', name); try { await SCENES[name]() } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); if (frames) await stop() } }
console.log([...s.errs].join('\n')); await s.browser.close()
