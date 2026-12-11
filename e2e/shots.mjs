import { chromium } from 'playwright-core'
const B = process.env.APP_URL || 'http://localhost:5173'
const out = process.env.SHOTS_DIR || '/workspace/insurewise-screens'
const only = process.argv[2]
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => m.type() === 'error' && errors.push(m.text()))
const shot = async (name, full = false) => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}.png`, fullPage: full }); console.log('saved', name) }
await page.goto(B + '/welcome'); await page.waitForLoadState('networkidle')
if (!only) await shot('01-get-started')
const r = await (await fetch('http://localhost:8080/api/auth/dev-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'manav@insurewise.local' }) })).json()
await page.evaluate(t => localStorage.setItem('insurewise.token', t), r.token)
const go = async (path, name, full) => { await page.goto(B + path); await page.waitForLoadState('networkidle'); await shot(name, full) }
await go('/', '05-home')
if (only === 'home') { await browser.close(); process.exit(0) }
await go('/clients', '06-clients')
const clients = await (await fetch('http://localhost:8080/api/clients?sort=CLIENT_NAME_ASC', { headers: { Authorization: 'Bearer ' + r.token } })).json()
const cb = clients.find(c => c.fullName.startsWith('Chandrakant'))
await go('/clients/' + cb.id, '07-client-details')
await go('/clients/new', '08-add-client')
await go('/renewals', '17-renewals')
await go('/resources', '18-resources')
await go('/profile', '09-profile')
await go('/profile/agencies', '10-agencies')
await go('/profile/notifications', '12-notification-settings')
await go('/notifications', '24-notification-inbox')
await go('/reminders', '20-reminders')
await page.goto(B + '/clients'); await page.waitForLoadState('networkidle'); await page.click('text=Sort By'); await shot('22-sort-popup')
await page.goto(B + '/clients'); await page.waitForLoadState('networkidle'); await page.click('[aria-label=Filters]'); await shot('23-clients-filter')
await ctx.close()
const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const p2 = await desk.newPage(); await p2.goto(B + '/welcome'); await p2.evaluate(t => localStorage.setItem('insurewise.token', t), r.token)
await p2.goto(B + '/'); await p2.waitForLoadState('networkidle'); await p2.waitForTimeout(700); await p2.screenshot({ path: `${out}/30-desktop-home.png` })
console.log('ERRORS', JSON.stringify(errors))
await browser.close()
