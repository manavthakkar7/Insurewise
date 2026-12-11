// Phase 2 screenshots (390x844 @2x) into SHOTS_DIR. Needs backend :8080 + vite :5173 with fresh seed data.
import { chromium } from 'playwright-core'
const B = process.env.APP_URL || 'http://localhost:5173'
const API = process.env.API_URL || 'http://localhost:8080'
const out = process.env.SHOTS_DIR || '/workspace/insurewise-screens'
const samples = new URL('../samples/', import.meta.url).pathname
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const shot = async (name, full = false) => { await page.waitForTimeout(600); await page.screenshot({ path: `${out}/${name}.png`, fullPage: full }); console.log('saved', name) }
const r = await (await fetch(API + '/api/auth/dev-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'manav@insurewise.local' }) })).json()
const H = { Authorization: 'Bearer ' + r.token }
await page.goto(B + '/welcome')
await page.evaluate((t) => localStorage.setItem('insurewise.token', t), r.token)
const go = async (path) => { await page.goto(B + path); await page.waitForLoadState('networkidle') }

await go('/'); await shot('40-home-insights-nudge')
await page.locator('.nudge-btn').first().click(); await page.waitForSelector('.nudge-text'); await shot('41-nudge-sheet')
await go('/profile/nudge-template'); await page.waitForSelector('.wa-bubble'); await page.waitForTimeout(500); await shot('42-nudge-template')
const clients = await (await fetch(API + '/api/clients?sort=CLIENT_NAME_ASC', { headers: H })).json()
const cb = clients.find((c) => c.fullName.startsWith('Chandrakant'))
await go('/clients/' + cb.id); await shot('43-client-details-family')
await go('/clients'); await shot('44-clients-families-chip')
await go('/families'); await shot('45-families-list')
const fams = await (await fetch(API + '/api/families', { headers: H })).json()
await go('/families/' + fams.find((f) => f.name.startsWith('Bamane')).id); await shot('46-family-view'); await shot('46b-family-view-full', true)
await page.click('text=Add member'); await page.waitForTimeout(400); await shot('47-family-add-member')
await go('/scan'); await shot('48-scan-upload')
const scan = async (file, name) => {
  await go('/scan')
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.upload-zone')])
  await fc.setFiles(samples + file)
  await page.waitForSelector('text=Review Details', { timeout: 60000 })
  await shot(name); await shot(name + '-full', true)
}
await scan('care-supreme-renewal.pdf', '49-scan-review-existing-client')
await scan('hdfc-optima-secure-scan.jpg', '50-scan-review-new-client-photo')
await go('/reports'); await page.waitForSelector('.kpi'); await shot('51-reports'); await shot('51b-reports-full', true)
await go('/profile'); await shot('52-profile-links')
console.log('ERRORS', JSON.stringify(errors))
await browser.close()
