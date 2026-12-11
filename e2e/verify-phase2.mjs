// Phase 2 API checks: OCR, nudges, families, reports. Run against a FRESH seed (delete backend/data first).
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const B = process.env.APP_URL || 'http://localhost:5173'
const samples = new URL('../samples/', import.meta.url).pathname
let T
const raw = async (path, opts = {}) => {
  const headers = { ...(opts.headers || {}) }
  if (T) headers.Authorization = 'Bearer ' + T
  let body = opts.body
  if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body) }
  return fetch(B + path, { method: opts.method || (body ? 'POST' : 'GET'), headers, body })
}
const j = async (path, opts) => {
  const r = await raw(path, opts)
  const ct = r.headers.get('content-type') || ''
  const data = ct.includes('json') ? await r.json() : await r.text()
  if (!r.ok) throw new Error(`${opts?.method || 'GET'} ${path} -> ${r.status} ${JSON.stringify(data)}`)
  return data
}
let fails = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1 } }
const status = async (path, opts) => (await raw(path, opts)).status
const upload = (file, type) => { const fd = new FormData(); fd.append('file', new Blob([readFileSync(samples + file)], { type }), file); return fd }
const v = (r, k) => r.fields[k]?.value

T = (await j('/api/auth/dev-login', { body: { email: 'manav@insurewise.local' } })).token
ok(!!T, 'dev login')

/* ---------------- OCR */
ok((await j('/api/ocr/status')).ocrAvailable === true, 'tesseract available')
const care = await j('/api/ocr/extract', { body: upload('care-supreme-renewal.pdf', 'application/pdf') })
ok(care.method === 'PDF_TEXT', 'care: text PDF read without OCR ' + care.method)
ok(v(care, 'policyNumber') === 'CS-1029384756' && v(care, 'fullName') === 'Chandrakant Tadoba Bamane', 'care: policy no + insured name')
ok(v(care, 'expiryDate') === '2027-11-28' && Number(v(care, 'premium')) === 21240 && Number(v(care, 'sumInsured')) === 1000000, 'care: dates, premium, sum insured')
ok(care.members.length === 3 && care.members[1].relation === 'spouse', 'care: 3 members with relations')
ok(care.match?.matchedBy === 'policy number' && care.match.policyId, 'care: matched existing client by policy number')
const df = care.match.diff.map((d) => d.field)
ok(['email', 'address', 'premium', 'expiryDate'].every((f) => df.includes(f)) && !df.includes('fullName') && !df.includes('mobile'), 'care: diff has only changed fields ' + df.join(','))
ok(care.fields.policyNumber.confidence >= 0.9, 'care: high confidence for insurer-format policy no')

const hdfc = await j('/api/ocr/extract', { body: upload('hdfc-optima-secure-new-client.pdf', 'application/pdf') })
ok(hdfc.match === null, 'hdfc: new client, no match')
ok(v(hdfc, 'policyNumber') === '2856204511876600000' && v(hdfc, 'mobile') === '9833077121' && v(hdfc, 'dob') === '1991-08-22', 'hdfc: spaced policy no, mobile, DOB')
ok(Number(v(hdfc, 'sumInsured')) === 1500000 && Number(v(hdfc, 'premium')) === 22349.2 && v(hdfc, 'policyType') === 'HEALTH', 'hdfc: lakh amounts + total premium + category')
ok(!!v(hdfc, 'agencyId') && v(hdfc, 'insurer') === 'HDFC ERGO', 'hdfc: insurer mapped to agency')

const jpg = await j('/api/ocr/extract', { body: upload('hdfc-optima-secure-scan.jpg', 'image/jpeg') })
ok(jpg.method === 'OCR_IMAGE' && v(jpg, 'fullName') === 'Ananya Rajesh Mehta' && v(jpg, 'expiryDate') === '2028-01-14', 'photo: OCR reads name + expiry')
ok(jpg.fields.fullName.confidence < hdfc.fields.fullName.confidence, 'photo: OCR fields get lower confidence')
const spdf = await j('/api/ocr/extract', { body: upload('hdfc-optima-secure-scan.pdf', 'application/pdf') })
ok(spdf.method === 'OCR_PDF' && v(spdf, 'mobile') === '9833077121' && v(spdf, 'policyNumber') === '2856204511876600000', 'image-only PDF: falls back to OCR')

const tata = await j('/api/ocr/extract', { body: upload('tata-aig-motor.pdf', 'application/pdf') })
ok(v(tata, 'policyType') === 'MOTOR' && Number(v(tata, 'sumInsured')) === 985000, 'tata: motor + IDV as sum insured')
ok(tata.match?.matchedBy === 'mobile number' && tata.match.clientName === 'Farhan Shaikh' && tata.match.policyId === null, 'tata: matched by mobile, new policy')
ok(!v(tata, 'mobile') || v(tata, 'mobile') === '9892233445', 'tata: helpline not taken as mobile')
ok(await status('/api/ocr/extract', { body: (() => { const f = new FormData(); f.append('file', new Blob([]), 'empty.pdf'); return f })() }) === 400, 'empty upload -> 400')
const legacy = await j('/api/policies/extract', { body: upload('hdfc-optima-secure-new-client.pdf', 'application/pdf') })
ok(legacy.fullName === 'Ananya Rajesh Mehta' && legacy.fieldsFound > 8, 'legacy quick-extract uses new parser')

/* ---------------- nudges */
const policy = (await j('/api/renewals?bucket=LEAD')).find((p) => p.clientName.startsWith('Narendra'))
const pv = await j(`/api/policies/${policy.id}/nudge`)
ok(pv.message.startsWith('Hi Narendra,') && pv.message.includes('Optima Secure') && pv.message.includes('Manav Thakkar'), 'nudge message rendered')
ok(pv.whatsappUrl.startsWith('https://wa.me/919930098765?text=Hi%20Narendra') && pv.smsUrl.startsWith('sms:+919930098765?body='), 'wa.me + sms: deep links')
ok(pv.providerEnabled === false && pv.nudgeCount === 1, 'provider off by default; seeded nudge counted')
const before = pv.nudgeCount
await j(`/api/policies/${policy.id}/nudges`, { body: { channel: 'WHATSAPP', message: 'Edited message' } })
const after = await j(`/api/policies/${policy.id}/nudge`)
ok(after.nudgeCount === before + 1 && after.lastNudgeChannel === 'WHATSAPP' && after.history[0].message === 'Edited message', 'nudge logged with edited text')
ok(Date.now() - new Date(after.lastNudgedAt).getTime() < 60000, 'last nudged = now')
ok((await j(`/api/policies/${policy.id}`)).lastNudgedAt === after.lastNudgedAt, 'policy carries lastNudgedAt')
ok(await status(`/api/policies/${policy.id}/nudges`, { body: { channel: 'PIGEON' } }) === 400, 'bad channel -> 400')
ok(await status(`/api/policies/${policy.id}/nudges`, { body: { channel: 'API' } }) === 400, 'API channel without provider -> 400')
ok((await j('/api/nudges')).length >= 5, 'nudge log list')

const tpl = await j('/api/nudge-template')
ok(tpl.template === tpl.defaultTemplate && tpl.placeholders.includes('dueDate'), 'default template + placeholders')
await j('/api/nudge-template', { method: 'PUT', body: { template: 'Namaste {clientName}! {insurer} renewal on {dueDate}.[[ Policy {policyNumber}.]][[ Ref {unknownThing}]]' } })
const custom = await j(`/api/policies/${policy.id}/nudge`)
ok(custom.message === `Namaste Narendra Sanghani! HDFC ERGO renewal on ${custom.message.match(/on (.*?)\./)[1]}. Policy HE-OPT-4455667.`, 'custom template; empty optional section dropped: ' + custom.message)
ok((await j('/api/nudge-template/preview', { body: { template: 'Hi {clientFirstName}' } })).message.startsWith('Hi '), 'template preview')
ok(await status('/api/nudge-template', { method: 'PUT', body: { template: 'x'.repeat(1600) } }) === 400, 'template too long -> 400')
ok((await j('/api/nudge-template', { method: 'PUT', body: { template: '' } })).template === tpl.defaultTemplate, 'reset to default')

/* ---------------- families */
let fams = await j('/api/families')
const bam = fams.find((f) => f.name === 'Bamane family')
ok(bam && bam.memberCount === 3 && bam.headName === 'Chandrakant Tadoba Bamane' && bam.policyCount === 4, 'seeded Bamane family: 3 members, 4 policies')
ok(Number(bam.totalPremium) === 36000 && bam.upcomingRenewals === 2, 'family totals + upcoming renewals')
const bamDetail = await j(`/api/families/${bam.id}`)
ok(bamDetail.policies.length === 4 && bamDetail.members[0].relation === 'HEAD', 'family view: all policies, head first')
ok((await j('/api/families?query=sunita')).length === 1, 'family search by member name')
const all = await j('/api/clients?sort=CLIENT_NAME_ASC')
ok((await j(`/api/clients?familyId=${bam.id}`)).length === 3, 'clients filtered by family')
ok((await j('/api/clients?query=sanghani%20family')).length === 3, 'clients search by family name')
const cb = all.find((c) => c.fullName.startsWith('Chandrakant'))
ok(cb.familyName === 'Bamane family' && cb.relation === 'HEAD', 'client carries family + relation')
const cbd = await j(`/api/clients/${cb.id}`)
ok(cbd.family?.members.length === 3 && cbd.client.email && cbd.client.dob === '1968-03-14', 'client detail: family + email + dob')

const meera = all.find((c) => c.fullName === 'Meera Iyer'), kavita = all.find((c) => c.fullName === 'Kavita Patil')
let fam = await j('/api/families', { body: { name: 'Iyer family', headClientId: meera.id } })
ok(fam.memberCount === 1 && fam.headClientId === meera.id, 'create family with head')
fam = await j(`/api/families/${fam.id}/members`, { body: { clientId: kavita.id, relation: 'SIBLING' } })
ok(fam.memberCount === 2, 'add existing client as member')
fam = await j(`/api/families/${fam.id}/members`, { body: { newClient: { fullName: 'Arjun Iyer', dob: '2015-04-02' }, relation: 'child' } })
const arjun = fam.members.find((m) => m.fullName === 'Arjun Iyer')
ok(fam.memberCount === 3 && arjun?.relation === 'CHILD' && arjun.dob === '2015-04-02', 'add new person as child')
ok(await status(`/api/families/${fam.id}/members`, { body: { clientId: kavita.id, relation: 'COUSIN' } }) === 400, 'unknown relation -> 400')
fam = await j(`/api/families/${fam.id}/members/${kavita.id}`, { method: 'PUT', body: { relation: 'HEAD' } })
ok(fam.headClientId === kavita.id && fam.members.find((m) => m.id === meera.id).relation === 'OTHER', 'switch head')
fam = await j(`/api/families/${fam.id}/members/${arjun.id}`, { method: 'DELETE' })
ok(fam.memberCount === 2 && (await j(`/api/clients/${arjun.id}`)).client.familyId === null, 'remove member keeps the client')
// moving a member to another family
fam = await j(`/api/families/${fam.id}/members`, { body: { clientId: cb.id, relation: 'OTHER' } })
ok((await j(`/api/families/${bam.id}`)).headClientId === null && fam.memberCount === 3, 'moving the head to another family clears old head')
await j(`/api/families/${fam.id}/members/${cb.id}`, { method: 'DELETE' })
await j(`/api/families/${bam.id}/members`, { body: { clientId: cb.id, relation: 'HEAD' } })
ok((await j(`/api/families/${bam.id}`)).headClientId === cb.id, 'restore head')
await j(`/api/families/${fam.id}`, { method: 'DELETE' })
ok((await j(`/api/clients/${meera.id}`)).client.familyId === null && !(await j('/api/families')).some((f) => f.id === fam.id), 'delete family ungroups members')

/* ---------------- client fields */
const nc = await j('/api/clients', { body: { fullName: 'Test Person', mobile: '9000011111', email: 't@example.com', dob: '1990-02-03', address: '1 Main Rd', policies: [] } })
ok(nc.client.email === 't@example.com' && nc.client.dob === '1990-02-03' && nc.client.address === '1 Main Rd', 'client email / dob / address saved')
await j(`/api/clients/${nc.client.id}`, { method: 'DELETE' })

/* ---------------- reports */
const rep = await j('/api/reports')
const t = rep.totals
ok(t.due === t.renewed + t.lapsed + t.upcoming && t.due > 0, `report totals add up (${t.renewed}+${t.lapsed}+${t.upcoming}=${t.due})`)
ok(t.retentionRate === Math.round(1000 * t.renewed / (t.renewed + t.lapsed)) / 10, 'retention = renewed / (renewed + lapsed) ' + t.retentionRate)
ok(rep.monthly.length === 13 && rep.monthly.reduce((s, m) => s + m.due, 0) === t.due, 'monthly series covers range and sums')
ok(rep.byInsurer[0].premium >= rep.byInsurer[rep.byInsurer.length - 1].premium && Math.round(rep.byInsurer.reduce((s, x) => s + x.share, 0)) >= 99, 'business by insurer sorted, shares ~100%')
ok(rep.byCategory.some((c) => c.name === 'Health') && rep.topClients.length > 0 && rep.topFamilies[0].name === 'Sanghani family', 'by category, top clients, top families')
ok(t.nudges >= 4 && rep.nudgesByChannel.WHATSAPP >= 3 && t.inForceSumInsured > 0, 'nudge counts + sum insured')
const due = (await j('/api/renewals?bucket=D7')).find((p) => p.status === 'EXPIRING')
await j(`/api/policies/${due.id}/renew`, { body: {} })
const rep2 = await j('/api/reports')
ok(rep2.totals.renewed === t.renewed + 1 && rep2.totals.upcoming === t.upcoming - 1, 'renewing moves a policy from upcoming to renewed')
const narrow = await j('/api/reports?from=2026-06-01&to=2026-06-30')
ok(narrow.monthly.length === 1 && narrow.from === '2026-06-01', 'custom date range')
ok(await status('/api/reports?from=2026-06-01&to=2026-01-01') === 400, 'inverted range -> 400')

const x = await raw('/api/reports/export.xlsx')
const xb = Buffer.from(await x.arrayBuffer())
ok(x.ok && x.headers.get('content-type').includes('spreadsheetml') && xb.subarray(0, 2).toString() === 'PK', 'xlsx export')
ok(/filename\*=UTF-8''insurewise-report-.*\.xlsx/.test(x.headers.get('content-disposition')), 'xlsx filename')
writeFileSync('/tmp/iw-report.xlsx', xb)
const wb = execFileSync('unzip', ['-p', '/tmp/iw-report.xlsx', 'xl/workbook.xml']).toString()
ok(['Summary', 'Monthly', 'By insurer', 'By category', 'Top clients', 'Top families', 'Renewal detail'].every((s) => wb.includes(`name="${s}"`)), 'xlsx has 7 sheets')
const csvBuf = Buffer.from(await (await raw('/api/reports/export.csv')).arrayBuffer())
const csv = csvBuf.toString('utf8')
const lines = csv.trim().split(/\r?\n/)
ok(csvBuf[0] === 0xef && csvBuf[1] === 0xbb && csvBuf[2] === 0xbf && lines[0].includes('Due date,Month,Status,Client'), 'csv header + BOM for Excel')
ok(lines.length - 1 === rep2.totals.due, `csv rows = due events (${lines.length - 1})`)

/* ---------------- isolation */
T = (await j('/api/auth/dev-login', { body: { email: 'other.agent@example.com', name: 'Other Agent' } })).token
ok((await j('/api/families')).length === 0 && (await j('/api/nudges')).length === 0 && (await j('/api/reports')).totals.due === 0, 'families / nudges / reports isolated per agent')
ok(await status(`/api/families/${bam.id}`) === 404 && await status(`/api/policies/${policy.id}/nudge`) === 404, 'cannot read another agent\'s family or nudge')
const o = await j('/api/ocr/extract', { body: upload('care-supreme-renewal.pdf', 'application/pdf') })
ok(o.match === null, 'OCR never matches another agent\'s clients')

console.log(fails ? `\n${fails} FAILED` : '\nALL PHASE 2 API CHECKS PASSED')
