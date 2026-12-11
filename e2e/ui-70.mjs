// Round-70 browser checks: Solar icons only, Home category -> Clients filter, Policy Type multi-select, Renewals Expired. FRESH seed.
import { chromium } from 'playwright-core'
const B = process.env.APP_URL || 'http://localhost:5173'
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
const icons = () => page.$$eval('svg', (els) => els.map((e) => ({ solar: e.classList.contains('solar-icon'), name: e.getAttribute('data-icon'), chart: !!e.closest('.report-card, .chart'), brand: !!e.closest('.btn-wa, .google-btn, .wa-icon') || e.querySelector('circle[fill="#25D366"]') !== null || e.querySelector('path[fill="#FFC107"]') !== null })))
const checkIcons = async (where) => {
  const list = await icons()
  const bad = list.filter((i) => !i.chart && !i.brand && (!i.solar || !/-(bold|linear)$/.test(i.name || '')))
  ok(list.length > 0 && bad.length === 0, `${where}: ${list.filter((i) => i.solar).length} Solar icons, no others${bad.length ? ' BAD: ' + JSON.stringify(bad.slice(0, 3)) : ''}`)
}

await page.goto(B + '/welcome'); await page.waitForSelector('.tile svg'); await checkIcons('welcome')
await page.click('text=Sign in with Google'); await page.click('text=Continue')
await page.waitForURL(B + '/'); await page.waitForSelector('text=Upcoming Renewals')
await checkIcons('home')
ok(await page.getAttribute('.bottom-nav a.active svg', 'data-icon') === 'home-2-bold', 'active tab uses the Bold icon')
ok((await page.$$eval('.bottom-nav a:not(.active) svg', (e) => e.map((x) => x.getAttribute('data-icon')))).every((n) => n.endsWith('-linear')), 'inactive tabs use Linear icons')
ok((await page.$$eval('.bottom-nav a', (e) => e.map((a) => a.textContent.trim()))).join('|') === 'Home|Clients|Renewals|Reports|Resources', 'five tab labels in order')
ok(!(await page.locator('.insight-card').count()), 'home has no reports summary card')
await page.click('.bottom-nav a:has-text("Reports")')
await page.waitForURL(/\/reports/)
ok(await page.getAttribute('.bottom-nav a.active svg', 'data-icon') === 'chart-2-bold', 'Reports tab active = Bold')
await page.click('.bottom-nav a:has-text("Home")')
await page.waitForURL(B + '/')
await page.waitForSelector('text=Upcoming Renewals')

// ---- 4. Home category -> Clients with filter applied
await page.click('.category[data-type=HEALTH]')
await page.waitForURL(/\/clients\?type=health$/)
await page.waitForSelector('.type-filter-chip[data-type=HEALTH]')
ok(true, 'Health category -> /clients?type=health with a visible Health chip')
await page.waitForSelector('.list .row'); await page.waitForTimeout(400)
const healthCount = await page.locator('.list .row').count()
ok(healthCount > 0, `filtered list shows ${healthCount} health clients`)
await checkIcons('clients (filtered)')

// ---- 3. multi-select via the Policy Type popover
await page.click('[data-testid=type-chip]')
await page.click('.popover .opt:has-text("Motor")'); await page.waitForTimeout(700)
ok(/type=health%2Cmotor|type=health,motor/.test(page.url()), 'adding Motor updates the URL (shareable)')
await page.mouse.click(200, 30); await page.waitForTimeout(300)
const both = await page.locator('.list .row').count()
ok(both >= healthCount && (await page.locator('.type-filter-chip').count()) === 2, `health+motor shows ${both} clients and two chips`)
await page.click('.type-filter-chip[data-type=HEALTH]'); await page.waitForTimeout(700)
ok(/type=motor$/.test(page.url()) && (await page.locator('.type-filter-chip').count()) === 1, 'clearing the Health chip leaves Motor')
await page.click('.type-filter-chip[data-type=MOTOR]'); await page.waitForTimeout(700)
ok(!page.url().includes('type=') && (await page.locator('.type-filter-chip').count()) === 0, 'clearing the last chip removes the filter')
// filter sheet section
await page.click('button[aria-label=Filters]'); await page.waitForSelector('[data-testid=policy-type-pills]')
const pills = await page.locator('[data-testid=policy-type-pills] .pill').allTextContents()
ok(['Health', 'Motor', 'Life', 'Travel', 'Home', 'Fire', 'Warehouse', 'P.A.', 'Top-up'].every((t) => pills.some((p) => p.includes(t))), 'More Filters lists every category: ' + pills.map((p) => p.replace(/\d+$/, '')).join(', '))
await page.click('[data-testid=policy-type-pills] .pill:has-text("Travel")'); await page.click('[data-testid=policy-type-pills] .pill:has-text("Fire")')
await page.click('button:has-text("Apply")'); await page.waitForTimeout(700)
ok(/type=travel%2Cfire|type=travel,fire/.test(page.url()), 'sheet multi-select applies Travel + Fire to the URL')
// shareable deep link
await page.goto(B + '/clients?type=motor'); await page.waitForSelector('.type-filter-chip[data-type=MOTOR]')
ok(await page.waitForSelector('.row:has-text("Eknath Ulvekar")', { timeout: 6000 }).then(() => true).catch(() => false), 'deep link /clients?type=motor works')

// ---- 2. Renewals Expired pill
await page.goto(B + '/renewals'); await page.click('.chip >> text=Expired'); await page.waitForTimeout(800)
const labels = await page.locator('.list .row .meta').allTextContents()
ok(labels.length > 0 && labels.every((t) => { const m = t.match(/Expired (\d+)d ago/); return m && Number(m[1]) <= 30 }), `Expired pill rows all expired <= 30d ago (${labels.length})`)
await page.locator('.list .row').first().click(); await page.waitForURL(/\/clients\/\d+$/); await page.waitForSelector('.cdetail-action >> text=Call')
ok(await page.isVisible('text=Client Details') && await page.isVisible('text=Add New Policy'), 'Renewals row opens client details')
await page.goto(B + '/renewals'); await page.waitForSelector('.list .row')
await checkIcons('renewals')
await page.click('.bottom-nav a:has-text("Renewals")')
ok(await page.getAttribute('.bottom-nav a.active svg', 'data-icon') === 'clock-circle-bold', 'Renewals tab active = Bold')

// client details with lapsed policy
const id = await page.evaluate(async () => {
  const t = localStorage.getItem('iw_token') || localStorage.getItem('token') || Object.values(localStorage).find((v) => typeof v === 'string' && v.split('.').length === 3)
  const r = await fetch('/api/renewals?bucket=LAPSED', { headers: { Authorization: 'Bearer ' + t } }); return (await r.json())[0]?.clientId
})
if (id) { await page.goto(B + '/clients/' + id); await page.waitForSelector('.status-tag'); ok(await page.isVisible('.status-tag.LAPSED >> text=Lapsed'), 'client details show Lapsed tag for >30d expiry'); await checkIcons('client details') }
else ok(false, 'found a lapsed client')

await page.goto(B + '/profile/feedback').catch(() => {}); await page.waitForTimeout(500)
if (await page.isVisible('.emoji-row')) { await checkIcons('feedback'); await page.click('.emoji >> nth=3'); ok(await page.getAttribute('.emoji.on svg', 'data-icon') === 'smile-circle-bold', 'feedback face selected = Bold') }

const favicon = await page.evaluate(() => [...document.querySelectorAll('link[rel~=icon], link[rel=apple-touch-icon], link[rel=manifest]')].map((l) => l.getAttribute('rel') + ' ' + l.getAttribute('href')))
console.log('INFO head icons: ' + favicon.join(' | '))
ok(['icon /favicon.svg', 'apple-touch-icon /apple-touch-icon.png', 'manifest /site.webmanifest'].every((x) => favicon.includes(x)), 'favicon, apple-touch-icon and manifest linked')
const assets = await page.evaluate(async () => Promise.all(['/favicon.svg', '/favicon-32.png', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/site.webmanifest'].map(async (u) => { const r = await fetch(u); return u + ' ' + r.status + ' ' + r.headers.get('content-type') })))
ok(assets.every((a) => / 200 /.test(a) && !/text\/html/.test(a)), 'icon files served: ' + assets.map((a) => a.split(' ')[0]).join(', '))
await page.goto(B + '/profile/agencies').catch(() => {}); await page.waitForTimeout(800)
const logoSrcs = await page.$$eval('.agency-logo img', (e) => e.map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })))
ok(logoSrcs.length >= 6 && logoSrcs.every((l) => l.src.startsWith('/assets/agencies/') && l.src.endsWith('.svg') && l.ok), `agency logos are crisp SVGs (${logoSrcs.length})`)
ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''))

// ---- year-wise pills on client details (expiry year; hidden when all policies share one year)
await page.goto(B + '/clients?q=Eknath'); await page.waitForTimeout(600); await page.click('text=Eknath Ulvekar')
await page.waitForURL(/\/clients\/\d+$/)
await page.waitForSelector('text=Add New Policy')
ok(!(await page.locator('[data-testid=year-pills]').count()), 'single-year client hides year pills')

await page.goto(B + '/clients?q=Chandrakant'); await page.waitForTimeout(600); await page.click('text=Chandrakant Tadoba Bamane')
await page.waitForURL(/\/clients\/\d+$/)
await page.waitForSelector('[data-testid=year-pills]')
const yearLabels = await page.$$eval('[data-testid=year-pill]', (els) => els.map((e) => e.getAttribute('data-year')))
ok(yearLabels[0] === 'all' && yearLabels.slice(1).join(',') === [...yearLabels.slice(1)].sort((a, b) => Number(b) - Number(a)).join(','), 'pills are All then years newest first')
ok(yearLabels.includes('2026') && yearLabels.includes('2027'), 'Chandrakant has 2026 and 2027 expiry-year pills')
ok(await page.getAttribute('[data-testid=year-pill][data-year=all]', 'aria-selected') === 'true', 'All is selected by default')
ok(await page.locator('[data-testid=policy-row]').count() === 3, 'All lists 3 policy rows')
await page.click('[data-testid=year-pill][data-year="2027"]')
ok(await page.getAttribute('[data-testid=year-pill][data-year="2027"]', 'aria-selected') === 'true', '2027 pill selected')
ok(await page.locator('[data-testid=policy-row]').count() === 1, '2027 filter shows 1 policy')
ok(await page.isVisible('[data-testid=policy-row] >> text=Motor'), '2027 row is the motor policy')
await page.click('[data-testid=year-pill][data-year=all]')
ok(await page.locator('[data-testid=policy-row]').count() === 3, 'All restores 3 policies')

// ---- sticky header + search/filter chrome on tab pages
const assertSticky = async (path, wantsSearch) => {
  await page.goto(B + path)
  await page.waitForSelector('[data-testid=sticky-chrome]')
  const can = await page.locator('.page').evaluate((el) => el.scrollHeight > el.clientHeight + 80)
  if (!can) { ok(true, `sticky chrome present on ${path} (page fits the viewport)`); return }
  ok(true, `sticky: ${path} has enough content to scroll`)
  await page.locator('.page').evaluate((el) => { el.scrollTop = 420 })
  await page.waitForTimeout(250)
  const r = await page.locator('[data-testid=sticky-chrome]').evaluate((el) => ({ top: el.getBoundingClientRect().top, on: el.classList.contains('is-scrolled') }))
  ok(r.on && Math.abs(r.top) < 2, `sticky chrome pinned at top on ${path} (top=${r.top}, scrolled=${r.on})`)
  if (wantsSearch) ok(await page.isVisible('.search'), `search stays visible while scrolled on ${path}`)
}
await assertSticky('/', true)
await assertSticky('/clients', true)
await assertSticky('/renewals', true)
await assertSticky('/reports', false)
await assertSticky('/resources', true)

await browser.close()
console.log(process.exitCode ? 'SOME FAILED' : 'ALL PASSED')
