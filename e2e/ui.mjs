import { chromium } from 'playwright-core'
const B = process.env.APP_URL || 'http://localhost:5173'
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()))
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
await page.goto(B + '/welcome'); await page.click('text=Sign in with Google'); await page.click('text=Continue')
await page.waitForURL(B + '/'); await page.waitForSelector('text=Upcoming Renewals'); ok(true, 'UI dev login -> Home')
await page.click('text=Due Today'); await page.waitForTimeout(500); ok(await page.isVisible('text=Eknath Ulvekar'), 'Due Today bucket lists Eknath')
await page.click('text=Eknath Ulvekar'); await page.waitForURL(/\/clients\/\d+$/); await page.waitForSelector('.cdetail-action >> text=Call')
ok(await page.isVisible('text=Client Details') && await page.isVisible('text=Add New Policy'), 'Home row opens client details')
ok(await page.locator('.cdetail-action').count() === 4 && await page.isVisible('.cdetail-action >> text=Call') && await page.isVisible('.cdetail-action >> text=Message') && await page.isVisible('.cdetail-action >> text=WhatsApp') && await page.isVisible('.cdetail-action >> text=Email'), 'client details has Call, Message, WhatsApp, Email actions')
await page.goto(B + '/'); await page.waitForSelector('text=Upcoming Renewals')

await page.click('.category >> text=Motor'); await page.waitForURL(/\/clients\?type=motor$/); await page.waitForTimeout(600); ok(await page.isVisible('text=Eknath Ulvekar'), 'category Motor -> clients filtered by Motor')
await page.goto(B + '/'); await page.waitForSelector('text=Upcoming Renewals')
await page.fill('input[placeholder^=Search]', 'Wadhwani'); await page.keyboard.press('Enter'); await page.waitForURL(/\/clients\?q=/); await page.waitForTimeout(600)
ok(await page.isVisible('text=Priya Wadhwani'), 'home search -> clients')
await page.click('text=Priya Wadhwani'); await page.waitForURL(/\/clients\/\d+$/); await page.waitForSelector('.cdetail-action >> text=Call')
ok(await page.isVisible('text=Client Details') && await page.isVisible('text=Priya Wadhwani'), 'Clients row opens client details')
// add client through the form
await page.goto(B + '/clients/new'); await page.fill('input[placeholder="Client’s full name"]', 'UI Test Client'); await page.fill('input[placeholder="10 digit mobile"]', '9811122233')
await page.click('.pill >> text=Travel'); await page.selectOption('select', { label: 'Tata AIG' })
const d = new Date(Date.now() + 5 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) // app runs on IST
await page.locator('input[type=date]').nth(2).fill(d) // 0 = DOB, 1 = start, 2 = expiry
await page.click('button:has-text("Add"):not(:has-text("More"))'); await page.waitForURL(/\/clients\/\d+$/); await page.waitForSelector('text=UI Test Client')
ok(await page.isVisible('text=5 days left'), 'UI add client -> details with 5 days left')
// upload policy copy via hidden input
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[aria-label="Upload policy copy"]')]); await fc.setFiles({ name: 'ui-copy.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ui') })
await page.waitForSelector('[aria-label="Download policy copy"]'); ok(true, 'UI policy copy upload')
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[aria-label="Download policy copy"]')]); ok(dl.suggestedFilename() === 'ui-copy.pdf', 'UI download ' + dl.suggestedFilename())
// settings lead days
await page.goto(B + '/profile/notifications'); await page.click('text=15 days'); await page.waitForTimeout(1500)
await page.goto(B + '/'); await page.waitForTimeout(800); ok(await page.isVisible('text=Due in 15d'), 'lead 15 reflected on Home')
await page.goto(B + '/profile/notifications'); await page.click('text=30 days'); await page.waitForTimeout(1500)
// notifications bell -> inbox -> deep link
await page.goto(B + '/notifications'); await page.click('.row >> nth=0'); await page.waitForTimeout(800); ok(/\/(clients|reminders)/.test(page.url()), 'notification deep link ' + page.url())
// add reminder
await page.goto(B + '/reminders/new'); await page.fill('input[placeholder^="e.g. Call"]', 'UI reminder'); await page.click('button:has-text("Save")'); await page.waitForURL(B + '/reminders'); await page.waitForTimeout(500)
ok(await page.isVisible('text=UI reminder'), 'UI add reminder')
// add agency
await page.goto(B + '/profile/agencies/new'); await page.selectOption('select', { label: 'Star Health and Allied Insurance' }); await page.fill('input[placeholder=Name]', 'UI Owner'); await page.click('button:has-text("Save")')
await page.waitForURL(B + '/profile/agencies'); await page.waitForTimeout(500); ok(await page.isVisible('text=UI Owner'), 'UI add agency')
// feedback & legal
await page.goto(B + '/profile/feedback'); await page.click('[aria-label="4 of 5"]'); await page.click('button:has-text("Submit")'); await page.waitForTimeout(500); ok(!page.url().endsWith('/feedback'), 'UI feedback submit')
await page.goto(B + '/profile/about/terms'); ok(await page.waitForSelector('text=1. Acceptance of Terms', { timeout: 6000 }).then(() => true).catch(() => false), 'terms render')
// cleanup the UI test client
await page.goto(B + '/clients?q=UI%20Test'); await page.waitForTimeout(600); await page.click('text=UI Test Client'); await page.waitForURL(/\/clients\/\d+$/); await page.click('text=Edit'); page.on('dialog', d => d.accept()); await page.click('text=Delete client'); await page.waitForURL(B + '/clients'); ok(true, 'UI delete client')
// logout
await page.goto(B + '/profile'); ok(!(await page.locator('.settings-row', { hasText: /^More$/ }).count()), 'Profile has no More row'); await page.click('text=Log Out'); await page.waitForURL(B + '/welcome'); ok(true, 'logout')
ok(errors.length === 0, 'no console errors ' + JSON.stringify(errors))
await browser.close()
