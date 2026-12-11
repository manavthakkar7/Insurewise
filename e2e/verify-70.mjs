// Round-70 API checks: 30-day Expired window in Renewals, multi-select Policy Type filter on Clients. Run on a FRESH seed.
const B = process.env.APP_URL || 'http://localhost:5173'
let T
const j = async (path) => {
  const r = await fetch(B + path, { headers: T ? { Authorization: 'Bearer ' + T } : {} })
  const data = await r.json().catch(() => null)
  return { status: r.status, data }
}
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
T = (await (await fetch(B + '/api/auth/dev-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'manav@insurewise.local' }) })).json()).token
ok(!!T, 'dev login')

// ---- 2. Expired pill only for 30 days after expiry
const expired = (await j('/api/renewals?bucket=EXPIRED')).data
ok(expired.length > 0 && expired.every((p) => p.status === 'EXPIRED' && p.daysLeft < 0 && p.daysLeft >= -30), `EXPIRED bucket only has policies expired 1-30 days ago (${expired.length})`)
ok(expired.some((p) => p.policyNumber === 'CS-1029001122'), 'policy expired 4 days ago is Expired')
const lapsedNos = ['IL-MOT-330918', 'BA-HG-907711', 'NIC-PA-55120']
ok(!expired.some((p) => lapsedNos.includes(p.policyNumber)), 'policies expired 41/96/163 days ago are not in Expired')
const lapsed = (await j('/api/renewals?bucket=LAPSED')).data
ok(lapsedNos.every((n) => lapsed.some((p) => p.policyNumber === n && p.status === 'LAPSED')), 'they are LAPSED instead')
const all = (await j('/api/renewals?bucket=ALL')).data
ok(!all.some((p) => p.status === 'LAPSED'), 'ALL bucket leaves lapsed policies out')
const sum = (await j('/api/renewals/summary')).data
ok(sum.expired === expired.length && sum.lapsed === lapsed.length && sum.expiredWindowDays === 30, `summary: expired ${sum.expired}, lapsed ${sum.lapsed}, window ${sum.expiredWindowDays}d`)
const lapsedClient = (await j('/api/clients/' + lapsed.find((p) => p.policyNumber === 'IL-MOT-330918').clientId)).data
ok(lapsedClient.policies.find((p) => p.policyNumber === 'IL-MOT-330918').status === 'LAPSED', 'client detail shows the old policy as LAPSED')

// ---- 3. Policy Type filter (multi-select)
const types = (await j('/api/clients/policy-types')).data
ok(['HEALTH', 'HEALTH_TOP_UP', 'MOTOR', 'FIRE', 'HOME', 'WAREHOUSE', 'TRAVEL', 'PA', 'LIFE'].every((t) => types.some((x) => x.type === t)), 'policy-types lists every category')
const ids = async (q) => new Set((await j('/api/clients' + q)).data.map((c) => c.id))
const health = await ids('?policyType=health'), motor = await ids('?policyType=MOTOR'), both = await ids('?policyType=health,motor')
ok(health.size === types.find((t) => t.type === 'HEALTH').clients && health.size > 0, `health filter matches count (${health.size})`)
let allHaveHealth = true
for (const id of health) { const d = (await j('/api/clients/' + id)).data; if (!d.policies.some((p) => p.policyType === 'HEALTH')) allHaveHealth = false }
ok(allHaveHealth, 'every client in the health filter holds a health policy')
ok(both.size === new Set([...health, ...motor]).size && [...health, ...motor].every((i) => both.has(i)), 'health,motor = union of both')
ok((await ids('?policyType=health-top-up')).size === types.find((t) => t.type === 'HEALTH_TOP_UP').clients, 'slug form health-top-up works')
ok((await j('/api/clients?policyType=spaceship')).status === 400, 'unknown type -> 400')
console.log(process.exitCode ? 'SOME FAILED' : 'ALL PASSED')
