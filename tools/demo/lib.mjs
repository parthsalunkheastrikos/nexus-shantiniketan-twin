import { chromium } from 'playwright'
export const BASE = 'http://127.0.0.1:4180'
export async function open(viewport = { width: 1920, height: 1080 }) {
  const browser = await chromium.launch({ headless: false, executablePath: process.env.LOCALAPPDATA + '/ms-playwright/chromium-1234/chrome-win64/chrome.exe', args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--hide-scrollbars'] })
  const context = await browser.newContext({ viewport })
  await context.addInitScript(() => localStorage.setItem('twin-moves-seen', '1'))
  const page = await context.newPage(), errs = new Set()
  page.on('pageerror', (e) => errs.add('PAGE ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.add(m.text().slice(0, 300)) })
  const go = async (q, wait = 4000) => { await page.evaluate((q) => { history.pushState(null, '', q); dispatchEvent(new PopStateEvent('popstate')) }, q); await page.waitForTimeout(wait) }
  const post = (u, body = {}) => page.evaluate(([u, body]) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()), [u, body])
  const boot = async (path = '/') => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); if (path === '/' || path.startsWith('/?')) await page.waitForFunction(() => document.querySelector('canvas') && !document.querySelector('.floor-rise'), null, { timeout: 90000 }); await page.waitForTimeout(7000) }
  return { browser, context, page, errs, go, post, boot }
}
