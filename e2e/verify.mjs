const B = process.env.APP_URL || 'http://localhost:5173' // through the Vite proxy
let T
const j = async (path, opts = {}) => {
  const headers = { ...(opts.headers || {}) }
  if (T) headers.Authorization = 'Bearer ' + T
  let body = opts.body
  if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body) }
  const r = await fetch(B + path, { method: opts.method || (body ? 'POST' : 'GET'), headers, body })
  const ct = r.headers.get('content-type') || ''
  const data = ct.includes('json') ? await r.json() : await r.text()
  if (!r.ok) throw new Error(`${opts.method || 'GET'} ${path} -> ${r.status} ${JSON.stringify(data)}`)
  return { data, r }
}
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
ok((await j('/api/health')).data.status === 'UP', 'health')
const cfg = (await j('/api/auth/config')).data; ok(cfg.devLoginEnabled && !cfg.googleEnabled, 'auth config ' + JSON.stringify(cfg))
// unauthenticated should be 401
const un = await fetch(B + '/api/clients'); ok(un.status === 401, 'unauth 401 got ' + un.status)
const login = (await j('/api/auth/dev-login', { body: { email: 'manav@insurewise.local' } })).data
T = login.token; ok(!!T && login.onboardingComplete, 'dev login ' + login.user.fullName)
ok((await j('/api/auth/me')).data.settings.renewalLeadDays === 30, 'default lead 30')
const sum = (await j('/api/renewals/summary')).data; ok(sum.dueInLeadWindow > 0, 'summary ' + JSON.stringify(sum))
const notes = (await j('/api/notifications?type=RENEWAL')).data; ok(notes.length === sum.dueInLeadWindow, `renewal notifications ${notes.length} (= lead window ${sum.dueInLeadWindow})`)
// the seeded reminder is due today at 09:00 IST, so before then there is legitimately none yet
const istHour = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }))
ok(istHour < 9 || (await j('/api/notifications?type=REMINDER')).data.length >= 1, 'reminder notification exists' + (istHour < 9 ? ' (skipped before 09:00 IST)' : ''))
const agencies = (await j('/api/agencies')).data; ok(agencies.length >= 6, 'agency catalog ' + agencies.length)
// agent agencies CRUD
const aa = (await j('/api/agent-agencies', { body: { agencyId: agencies[0].id, ownedByName: 'Test Owner' } })).data
await j('/api/agent-agencies/' + aa.id, { method: 'PUT', body: { agencyId: agencies[1].id, ownedByName: 'Test Owner 2' } })
ok((await j('/api/agent-agencies')).data.some(x => x.id === aa.id && x.ownedByName === 'Test Owner 2'), 'agent-agency create/update')
await j('/api/agent-agencies/' + aa.id, { method: 'DELETE' }); ok(!(await j('/api/agent-agencies')).data.some(x => x.id === aa.id), 'agent-agency delete')
const newCarrier = (await j('/api/agencies', { body: { name: 'SBI General Insurance' } })).data; ok(!!newCarrier.id, 'new carrier')
// client + policy CRUD
const ist = (ms = 0) => new Date(Date.now() + ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) // app dates are IST
const exp = ist(10 * 86400000)
const created = (await j('/api/clients', { body: { fullName: 'Test Client', mobile: '9876543210', policies: [{ policyType: 'MOTOR', agencyId: newCarrier.id, productName: 'Test Motor', policyNumber: 'TST-123', expiryDate: exp }] } })).data
const cid = created.client.id, pid = created.policies[0].id
ok(created.policies[0].status === 'EXPIRING' && created.policies[0].daysLeft === 10, 'client+policy create, status ' + created.policies[0].status)
ok((await j('/api/notifications?type=RENEWAL')).data.some(n => n.policyId === pid), 'new policy got renewal notification immediately')
ok((await j('/api/clients?query=tst-123')).data.some(c => c.id === cid), 'search by policy number')
ok((await j('/api/clients?query=sbi')).data.some(c => c.id === cid), 'search by carrier')
await j('/api/clients/' + cid, { method: 'PUT', body: { fullName: 'Test Client Renamed', mobile: '9876543210' } })
ok((await j('/api/clients/' + cid)).data.client.fullName === 'Test Client Renamed', 'client update')
const p2 = (await j(`/api/clients/${cid}/policies`, { body: { policyType: 'HEALTH', agencyId: agencies[0].id, expiryDate: '2027-06-01' } })).data
await j('/api/policies/' + p2.id, { method: 'PUT', body: { policyType: 'HEALTH_TOP_UP', agencyId: agencies[0].id, expiryDate: '2027-07-01' } })
ok((await j('/api/policies/' + p2.id)).data.policyType === 'HEALTH_TOP_UP', 'policy add/update')
// upload + download policy doc
const fd = new FormData(); fd.append('file', new Blob(['%PDF-1.4 test policy copy'], { type: 'application/pdf' }), 'copy.pdf')
ok((await j(`/api/policies/${pid}/document`, { body: fd })).data.hasDocument, 'policy doc upload')
const dl = await j(`/api/policies/${pid}/document`); ok(String(dl.data).includes('test policy copy') && /copy\.pdf/.test(dl.r.headers.get('content-disposition')), 'policy doc download')
// extract
const ex = new FormData(); ex.append('file', new Blob(['Insured: Ramesh Gupta\nMobile 9123456789\nPolicy No: HDF-99887766\nHDFC ERGO Optima Secure health\nPeriod 01/02/2026 to 31/01/2027\nPremium: INR 12,500'], { type: 'text/plain' }), 'policy.txt')
const exr = (await j('/api/policies/extract', { body: ex })).data; ok(exr.fullName === 'Ramesh Gupta' && exr.policyNumber === 'HDF-99887766' && exr.expiryDate === '2027-01-31', 'extract ' + JSON.stringify(exr))
// renew
const ren = (await j(`/api/policies/${pid}/renew`, { method: 'POST', body: {} })).data; ok(ren.status === 'RENEWED', 'renew -> ' + ren.status)
ok(!(await j('/api/notifications?type=RENEWAL&unread=true')).data.some(n => n.policyId === pid), 'renewed policy alert cleared')
ok((await j('/api/renewals?bucket=RENEWED')).data.some(p => p.id === pid), 'renewals RENEWED bucket')
await j('/api/policies/' + p2.id, { method: 'DELETE' })
await j('/api/clients/' + cid, { method: 'DELETE' }); ok(!(await j('/api/clients')).data.some(c => c.id === cid), 'client delete')
// resources
const rf = new FormData(); rf.append('file', new Blob(['brochure body'], { type: 'text/plain' }), 'brochure.txt'); rf.append('title', 'Test Brochure'); rf.append('category', 'BROCHURE'); rf.append('agencyId', agencies[0].id)
const res = (await j('/api/resources', { body: rf })).data; ok(res.category === 'BROCHURE' && res.fileType === 'TXT', 'resource upload')
ok((await j('/api/resources?type=BROCHURE&query=test')).data.some(r => r.id === res.id), 'resource filter/search')
ok((await j(`/api/resources/${res.id}/download`)).data === 'brochure body', 'resource download')
const seeded = (await j('/api/resources')).data.find(r => r.title === 'Portability Form'); const sd = await j(`/api/resources/${seeded.id}/download`); ok(String(sd.data).startsWith('%PDF'), 'seeded resource PDF download')
await j('/api/resources/' + res.id, { method: 'DELETE' }); ok(!(await j('/api/resources')).data.some(r => r.id === res.id), 'resource delete')
// reminders
const rem = (await j('/api/reminders', { body: { title: 'Test reminder', date: ist(), time: '00:01', remindWhen: 'ONCE' } })).data
ok((await j('/api/notifications?type=REMINDER')).data.some(n => n.reminderId === rem.id), 'due reminder -> notification')
await j('/api/reminders/' + rem.id, { method: 'DELETE' })
// lead days
const s7 = (await j('/api/users/me/settings', { method: 'PUT', body: { renewalLeadDays: 7 } })).data
const sum7 = (await j('/api/renewals/summary')).data; ok(s7.renewalLeadDays === 7 && sum7.leadDays === 7 && sum7.dueInLeadWindow === sum7.dueIn7d, 'lead=7 summary ' + JSON.stringify(sum7))
const unread7 = (await j('/api/notifications?type=RENEWAL&unread=true')).data; ok(unread7.length === sum7.dueInLeadWindow, `stale alerts cleared: ${unread7.length} unread renewal alerts`)
const s60 = (await j('/api/users/me/settings', { method: 'PUT', body: { renewalLeadDays: 60 } })).data
const sum60 = (await j('/api/renewals/summary')).data; ok(sum60.dueInLeadWindow > sum.dueInLeadWindow, 'lead=60 window ' + sum60.dueInLeadWindow)
ok((await j('/api/notifications?type=RENEWAL&unread=true')).data.length === sum60.dueInLeadWindow, 'alerts created for 60-day window')
const off = (await j('/api/users/me/settings', { method: 'PUT', body: { renewalsEnabled: false } })).data; ok(!off.enableAllNotifications && !off.renewalsEnabled, 'toggle off -> enableAll false')
const all = (await j('/api/users/me/settings', { method: 'PUT', body: { enableAllNotifications: true, renewalLeadDays: 30 } })).data; ok(all.renewalsEnabled && all.remindersEnabled && all.renewalLeadDays === 30, 'enable all + reset 30')
const bad = await fetch(B + '/api/users/me/settings', { method: 'PUT', headers: { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' }, body: JSON.stringify({ renewalLeadDays: 0 }) }); ok(bad.status === 400, 'lead 0 rejected ' + bad.status)
// notifications read
const n1 = (await j('/api/notifications')).data[0]; await j(`/api/notifications/${n1.id}/read`, { method: 'POST' })
const c1 = (await j('/api/notifications/unread-count')).data.count; await j('/api/notifications/read-all', { method: 'POST' }); ok((await j('/api/notifications/unread-count')).data.count === 0 && c1 >= 0, 'read / read-all')
// feedback, search, onboarding for new user
ok((await j('/api/feedback', { body: { rating: 5, comment: 'great' } })).data.ok, 'feedback')
ok((await j('/api/search?q=care')).data.agencies.length > 0, 'search endpoint')
const nu = (await j('/api/auth/dev-login', { body: { email: 'new.agent@example.com', name: 'New Agent' } })).data; T = nu.token
ok(!nu.onboardingComplete, 'new user needs onboarding')
const otp = (await j('/api/auth/mobile/send-otp', { body: { mobile: '9000000001' } })).data
ok((await j('/api/auth/mobile/verify-otp', { body: { otp: otp.devOtp } })).data.verified, 'otp verify')
ok((await j('/api/users/me', { method: 'PUT', body: { fullName: 'New Agent', email: 'new.agent@example.com' } })).data.onboardingComplete, 'confirm details completes onboarding')
ok((await j('/api/clients')).data.length === 0, 'data isolated between agents')
const g = await fetch(B + '/api/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"idToken":"x"}' }); ok(g.status === 503, 'google login w/o client id -> 503 ' + g.status)
