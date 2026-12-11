// Phase 2 browser checks: nudge, template, families, scan (update + create), reports exports. Run on a FRESH seed.
import { chromium } from 'playwright-core'
const B = process.env.APP_URL || 'http://localhost:5173'
const samples = new URL('../samples/', import.meta.url).pathname
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
const page = await ctx.newPage()
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
let fails = 0
const seen = (sel, timeout = 6000) => page.waitForSelector(sel, { timeout }).then(() => true).catch(() => false)
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1 } }
page.on('dialog', (d) => d.accept())
// capture deep links instead of leaving the app
await page.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null } })

await page.goto(B + '/welcome'); await page.click('text=Sign in with Google'); await page.click('text=Continue')
await page.waitForURL(B + '/'); await page.waitForSelector('text=Upcoming Renewals')

// ---- home insight card + nudge
ok(!(await page.locator('.insight-card').count()), 'home: no reports summary card')
ok(await page.isVisible('.bottom-nav a:has-text("Reports")'), 'Reports tab in bottom nav')
await page.click('.bucket >> text=Due in 30d'); await page.waitForTimeout(500)
const row = page.locator('.row', { hasText: 'Narendra Sanghani' }).first()
await row.locator('.nudge-btn').click()
await page.waitForSelector('.nudge-text')
ok((await page.inputValue('.nudge-text')).startsWith('Hi Narendra'), 'nudge sheet prefilled')
ok(await page.isVisible('text=Already nudged'), 'recent-nudge warning shown')
await page.fill('.nudge-text', 'Hi Narendra, renewal time! – Manav')
await page.click('.btn-wa'); await page.waitForTimeout(800)
const opened = await page.evaluate(() => window.__opened)
ok(opened.length === 1 && opened[0] === 'https://wa.me/919930098765?text=' + encodeURIComponent('Hi Narendra, renewal time! – Manav'), 'WhatsApp deep link with edited text')
await page.waitForTimeout(800)
ok(await row.locator('text=Nudged today').isVisible(), 'row shows "Nudged today"')

// ---- template
await page.goto(B + '/profile'); await page.click('text=Renewal message'); await page.waitForSelector('.wa-bubble')
await page.fill('textarea[aria-label=Template]', 'Hello '); await page.click('.placeholder-chips >> text=First name')
await page.waitForTimeout(700)
ok((await page.textContent('.wa-bubble')).startsWith('Hello '), 'template live preview')
await page.click('button:has-text("Save")'); await page.waitForTimeout(500)
await page.click('text=Reset to default'); await page.click('button:has-text("Save")'); await page.waitForTimeout(500)
ok(!(await page.isVisible('text=Reset to default')), 'template saved and reset')

// ---- families
await page.goto(B + '/clients'); await page.click('.chip >> text=Families'); await page.waitForURL(/\/families$/)
ok(await seen('text=Bamane family') && await seen('text=Sanghani family'), 'families list')
await page.click('text=Bamane family'); await page.waitForSelector('text=Upcoming renewals')
ok(await page.isVisible('.rel-tag.SPOUSE') && await page.isVisible('text=Sunita Chandrakant Bamane'), 'family view members with relations')
await page.click('text=Add member'); await page.click('.segmented >> text=New person')
await page.fill('input[aria-label="Full name"]', 'Priti Bamane'); await page.click('.sheet .pill >> text=Child'); await page.click('button:has-text("Add to family")')
await page.waitForTimeout(800); ok(await page.isVisible('.row >> text=Priti Bamane'), 'add new member from family view')
await page.click('.row >> text=Priti Bamane'); await page.click('text=Remove from family'); await page.waitForTimeout(800)
ok(!(await page.isVisible('.row >> text=Priti Bamane')), 'remove member')
// create a family from client details
await page.goto(B + '/clients?q=Kavita'); await page.waitForTimeout(600); await page.click('text=Kavita Patil')
await page.waitForURL(/\/clients\/\d+$/)
await page.click('.family-empty >> text=New'); await page.click('button:has-text("Create family")'); await page.waitForTimeout(800)
ok(await page.isVisible('.family-card >> text=Patil family'), 'create family from client details')

// ---- scan: existing client (Care renewal copy)
const scan = async (file) => {
  await page.goto(B + '/'); await page.click('text=Upload'); await page.waitForURL(/\/scan$/)
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.upload-zone')])
  await fc.setFiles(samples + file)
  await page.waitForSelector('text=Review Details', { timeout: 60000 })
}
await scan('care-supreme-renewal.pdf')
ok(await page.isVisible('text=is already your client') && await page.isVisible('text=Matched by policy number'), 'scan: existing client matched')
ok(await page.isVisible('text=recorded as a renewal'), 'scan: later expiry flagged as renewal')
ok(await page.isVisible('text=already in family'), 'scan: covered members already in family')
await page.click('.diff-row:has-text("Address")') // skip the address change
const label = await page.textContent('.bottom-cta .btn-primary')
ok(label === 'Apply 5 changes', 'scan: unticking a change updates the count (' + label + ')')
await page.click('.bottom-cta .btn-primary'); await page.waitForURL(/\/clients\/\d+$/); await page.waitForTimeout(800)
ok(await page.isVisible('text=Expiry on 28/11/27'), 'scan: policy renewed to new expiry')
ok((await page.getAttribute('a.cdetail-action:has-text("Email")', 'href')) === 'mailto:c.bamane1968@gmail.com', 'scan: email applied (mailto action)')
await page.click('.cdetail-wrap .pill-btn:has-text("Edit")')
await page.waitForSelector('text=Edit Client')
await page.waitForFunction(() => document.querySelector('input[type=email]')?.value === 'c.bamane1968@gmail.com', { timeout: 8000 })
ok((await page.inputValue('input[type=email]')) === 'c.bamane1968@gmail.com' && (await page.inputValue('textarea.input')).includes('B-402, Shanti Niwas'), 'scan: email applied, skipped address kept')

// ---- scan: new client from a phone photo
await scan('hdfc-optima-secure-scan.jpg')
ok(await page.isVisible('text=OCR on photo'), 'scan: photo goes through OCR')
ok((await page.inputValue('input[aria-label=Name]')) === 'Ananya Rajesh Mehta', 'scan: name prefilled for review')
ok(await page.locator('.conf-badge').count() > 8, 'scan: confidence badges shown')
await page.fill('input[aria-label=Email]', 'ananya@example.com')
ok(await page.isVisible('.conf-badge.edited'), 'scan: edited field marked')
await page.click('.pill >> text=Health'); // category confirmed by agent
await page.click('.bottom-cta .btn-primary'); await page.waitForURL(/\/clients\/\d+$/); await page.waitForTimeout(800)
ok(await page.isVisible('text=Ananya Rajesh Mehta') && (await page.getAttribute('a.cdetail-action:has-text("Email")', 'href')) === 'mailto:ananya@example.com' && await page.isVisible('text=my:Optima Secure'), 'scan: new client + policy created')
ok(await page.isVisible('[aria-label="Download policy copy"]'), 'scan: file saved as policy copy')

// ---- reports
await page.goto(B + '/profile'); await page.click('text=Reports'); await page.waitForSelector('.kpi')
ok(await page.isVisible('text=Retention') && await page.isVisible('text=Renewals by month') && await page.isVisible('text=Business by insurer'), 'reports: KPIs + charts')
await page.click('.chip >> text=This month'); await page.waitForTimeout(800)
ok(await page.isVisible('text=Retention'), 'reports: preset range')
const [x] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Export Excel")')])
ok(/^insurewise-report-.*\.xlsx$/.test(x.suggestedFilename()), 'reports: Excel download ' + x.suggestedFilename())
const [c] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Export CSV")')])
ok(/^insurewise-renewals-.*\.csv$/.test(c.suggestedFilename()), 'reports: CSV download ' + c.suggestedFilename())

ok(errors.length === 0, 'no console errors ' + JSON.stringify(errors))
console.log(fails ? `\n${fails} FAILED` : '\nALL PHASE 2 UI CHECKS PASSED')
await browser.close()
