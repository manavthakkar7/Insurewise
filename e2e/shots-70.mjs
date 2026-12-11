// Round-70 screenshots (390x844) into /workspace/insurewise-screens with prefix 70-.
import { chromium } from 'playwright-core'
const B = process.env.APP_URL || 'http://localhost:5173'
const OUT = process.env.SHOTS_DIR || '/workspace/insurewise-screens'
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage()
const shot = async (name, opts = {}) => { await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/${name}.png`, ...opts }); console.log(name) }
await page.goto(B + '/welcome'); await page.waitForSelector('.tile svg'); await shot('70-welcome')
await page.click('text=Sign in with Google'); await page.click('text=Continue'); await page.waitForURL(B + '/'); await page.waitForSelector('.categories')
await shot('70-home')
await page.click('text=See All'); await shot('70-home-all-categories')
await shot('70-tab-bar', { clip: { x: 0, y: 844 - 96, width: 390, height: 96 } })
await page.click('.category[data-type=HEALTH]'); await page.waitForSelector('.type-filter-chip'); await page.waitForSelector('.list .row')
await shot('70-clients-type-health')
await page.click('[data-testid=type-chip]'); await page.click('.popover .opt:has-text("Motor")'); await shot('70-clients-type-popover')
await page.mouse.click(200, 30)
await page.click('button[aria-label=Filters]'); await page.waitForSelector('[data-testid=policy-type-pills]'); await shot('70-clients-more-filters')
await page.goto(B + '/renewals'); await page.waitForSelector('.list .row'); await shot('70-renewals')
await page.click('.chip >> text=Expired'); await page.waitForTimeout(500); await shot('70-renewals-expired')
const tok = await page.evaluate(() => Object.values(localStorage).find((v) => typeof v === 'string' && v.split('.').length === 3))
const lapsed = await (await fetch(B + '/api/renewals?bucket=LAPSED', { headers: { Authorization: 'Bearer ' + tok } })).json()
await page.goto(B + '/clients/' + lapsed[0].clientId); await page.waitForSelector('.status-tag'); await shot('70-client-details-lapsed')
const exp = await (await fetch(B + '/api/renewals?bucket=EXPIRED', { headers: { Authorization: 'Bearer ' + tok } })).json()
await page.goto(B + '/clients/' + exp[0].clientId); await page.waitForSelector('.status-tag'); await shot('70-client-details')
await page.goto(B + '/profile'); await shot('70-profile')
await page.goto(B + '/profile/feedback'); await page.click('.emoji >> nth=3'); await shot('70-feedback')
await browser.close()
