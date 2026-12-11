import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { api, downloadFile } from '../api'
import { dmy, inr, inrShort } from '../format'
import type { ReportData } from '../types'
import { Sheet, Spinner, StickyChrome, toast, TopHeader, useAsync } from '../ui'
import { EmptyState } from '../components/EmptyState'

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const monthEnd = (y: number, m: number) => new Date(y, m + 1, 0)

function presetRange(key: string): { from: string; to: string } {
  const t = new Date()
  const y = t.getFullYear(), m = t.getMonth()
  switch (key) {
    case 'MONTH': return { from: iso(new Date(y, m, 1)), to: iso(monthEnd(y, m)) }
    case 'NEXT3': return { from: iso(t), to: iso(monthEnd(y, m + 2)) }
    case 'LAST3': return { from: iso(new Date(y, m - 2, 1)), to: iso(monthEnd(y, m)) }
    case 'FY': {
      const fy = m >= 3 ? y : y - 1
      return { from: `${fy}-04-01`, to: `${fy + 1}-03-31` }
    }
    default: return { from: iso(new Date(y, m - 11, 1)), to: iso(monthEnd(y, m + 1)) }
  }
}
const PRESETS = [
  { key: 'YEAR', label: '12 months' }, { key: 'MONTH', label: 'This month' }, { key: 'NEXT3', label: 'Next 3 months' },
  { key: 'LAST3', label: 'Last 3 months' }, { key: 'FY', label: 'This F.Y.' },
]
const CAT_COLORS = ['#007AFF', '#38C793', '#FF9F0A', '#AF52DE', '#FF375F', '#5AC8FA', '#8E8E93', '#FFD60A', '#30B0C7']

export default function Reports() {
  const nav = useNavigate()
  const [preset, setPreset] = useState('YEAR')
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null)
  const [customSheet, setCustomSheet] = useState(false)
  const range = custom || presetRange(preset)
  const { data: r, loading, error } = useAsync(() => api<ReportData>(`/api/reports?from=${range.from}&to=${range.to}`), [range.from, range.to])
  const qs = `from=${range.from}&to=${range.to}`
  const exportFile = (kind: 'xlsx' | 'csv') =>
    downloadFile(`/api/reports/export.${kind}?${qs}`, `insurewise-report.${kind}`).then(() => toast(kind === 'xlsx' ? 'Excel report downloaded' : 'CSV downloaded')).catch((e) => toast(e.message, true))

  return (
    <>
      <StickyChrome>
      <TopHeader title="Reports" />
      <div className="chips">
        {PRESETS.map((p) => (
          <button key={p.key} className={`chip${!custom && preset === p.key ? ' selected' : ''}`} onClick={() => { setCustom(null); setPreset(p.key) }}>{p.label}</button>
        ))}
        <button className={`chip${custom ? ' selected' : ''}`} onClick={() => setCustomSheet(true)}>{custom ? `${dmy(custom.from)} – ${dmy(custom.to)}` : 'Custom'}</button>
      </div>
      </StickyChrome>

      <div className="hint px" style={{ marginTop: -4, marginBottom: 10 }}>{dmy(range.from)} – {dmy(range.to)} • renewals are counted in the month the policy was due</div>

      {error && (
        <EmptyState illustration="reports" title="Couldn’t load the report">
          {error}
        </EmptyState>
      )}
      {loading && !r ? <Spinner /> : r && (
        <div className={loading ? 'dim' : ''}>
          <div className="kpis">
            <Kpi big label="Retention" value={r.totals.retentionRate === null ? '—' : `${r.totals.retentionRate}%`}
              sub={`${r.totals.renewed} renewed • ${r.totals.lapsed} lapsed`} tone={r.totals.retentionRate !== null && r.totals.retentionRate < 75 ? 'bad' : 'good'} />
            <Kpi label="Premium renewed" value={inrShort(r.totals.renewedPremium)} sub={`${r.totals.renewed} policies`} tone="good" />
            <Kpi label="Still to renew" value={inrShort(r.totals.upcomingPremium)} sub={`${r.totals.upcoming} due`} tone="blue" />
            <Kpi label="Lost to lapse" value={inrShort(r.totals.lapsedPremium)} sub={`${r.totals.lapsed} policies`} tone="bad" />
            <Kpi label="In-force premium" value={inrShort(r.totals.inForcePremium)} sub={`${r.totals.inForcePolicies} policies • ${r.totals.clients} clients`} />
            <Kpi label="Terms started" value={inrShort(r.totals.newPremium)} sub={`${r.totals.newPolicies} new or renewed policies`} />
            <Kpi label="Nudges sent" value={String(r.totals.nudges)} sub={r.totals.nudges ? `${r.totals.nudgedThenRenewed} renewed after` : 'WhatsApp & SMS'} />
          </div>

          <Section title="Renewals by month">
            <MonthChart data={r.monthly} />
            <div className="legend"><span><i style={{ background: '#38C793' }} />Renewed</span><span><i style={{ background: '#FF453A' }} />Lapsed</span><span><i style={{ background: '#9CC8FB' }} />Upcoming</span></div>
          </Section>

          <Section title="Business by insurer" note="in-force premium">
            {r.byInsurer.length === 0 ? (
              <EmptyState compact illustration="reports" title="No policies in force">
                Add clients and policies to see in-force premium by insurer.
              </EmptyState>
            ) : (
              <div className="hbars">
                {r.byInsurer.map((x) => (
                  <div key={x.name} className="hbar">
                    <div className="hb-top"><span>{x.name}</span><b>{inr(x.premium)}</b></div>
                    <div className="hb-track"><div style={{ width: `${Math.max(2, (x.premium / r.byInsurer[0].premium) * 100)}%`, background: x.color && x.color !== '#FFE000' ? x.color : x.color ? '#E6C800' : '#007AFF' }} /></div>
                    <div className="hint">{x.count} {x.count === 1 ? 'policy' : 'policies'} • {x.share}%</div>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Business by category" note="in-force premium">
            <Donut items={r.byCategory} />
          </Section>

          <Section title="Top clients">
            {r.topClients.slice(0, 5).map((c, i) => (
              <button key={c.clientId} className="rank-row" onClick={() => nav(`/clients/${c.clientId}`)}>
                <span className="rank">{i + 1}</span><span className="initials sm">{c.initials}</span>
                <span className="grow"><b>{c.name}</b><span className="hint">{c.policies} {c.policies === 1 ? 'policy' : 'policies'}{c.familyName ? ` • ${c.familyName}` : ''}</span></span>
                <b>{inr(c.premium)}</b>
              </button>
            ))}
          </Section>

          {r.topFamilies.length > 0 && (
            <Section title="Top families">
              {r.topFamilies.slice(0, 5).map((f, i) => (
                <button key={f.familyId} className="rank-row" onClick={() => nav(`/families/${f.familyId}`)}>
                  <span className="rank">{i + 1}</span><span className="initials sm"><Icon name="users-group-rounded-linear" size={15} /></span>
                  <span className="grow"><b>{f.name}</b><span className="hint">{f.members} members • {f.policies} policies</span></span>
                  <b>{inr(f.premium)}</b>
                </button>
              ))}
            </Section>
          )}

          {r.lapsedList.length > 0 && (
            <Section title="Lapsed – worth a call" note={`${r.lapsedList.length}`}>
              {r.lapsedList.map((x) => (
                <button key={x.policyId} className="rank-row" onClick={() => nav(`/clients/${x.clientId}`)}>
                  <span className="grow"><b>{x.clientName}</b><span className="hint">{x.insurer} • {x.productName || x.category} • due {dmy(x.dueDate)}</span></span>
                  <b className="urgent">{inr(x.premium)}</b>
                </button>
              ))}
            </Section>
          )}

          <div className="px export-row">
            <button className="btn btn-secondary" onClick={() => exportFile('xlsx')}><Icon name="file-text-linear" size={18} /> Export Excel</button>
            <button className="btn btn-secondary" onClick={() => exportFile('csv')}><Icon name="download-minimalistic-linear" size={18} /> Export CSV</button>
          </div>
        </div>
      )}
      {customSheet && <CustomRange initial={range} onClose={() => setCustomSheet(false)} onApply={(v) => { setCustom(v); setCustomSheet(false) }} />}
    </>
  )
}

function Kpi({ label, value, sub, tone, big }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'blue'; big?: boolean }) {
  return (
    <div className={`kpi${big ? ' big' : ''}${tone ? ` ${tone}` : ''}`}>
      <span className="kl">{label}</span>
      <b>{value}</b>
      {sub && <span className="ks">{sub}</span>}
    </div>
  )
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="px" style={{ marginBottom: 14 }}>
      <div className="card report-card">
        <div className="card-head"><span>{title}</span>{note && <span className="hint">{note}</span>}</div>
        <div className="rc-body">{children}</div>
      </div>
    </div>
  )
}

function MonthChart({ data }: { data: ReportData['monthly'] }) {
  const H = 140, W = Math.max(300, data.length * 30)
  const max = Math.max(1, ...data.map((d) => d.renewed + d.lapsed + d.upcoming))
  const bw = Math.min(18, (W / data.length) * 0.55)
  const step = W / data.length
  const ticks = useMemo(() => [0, Math.ceil(max / 2), max], [max])
  return (
    <div className="chart-scroll">
      <svg width="100%" viewBox={`0 0 ${W + 24} ${H + 28}`} role="img" aria-label="Renewals by month">
        {ticks.map((t) => {
          const y = 6 + H - (t / max) * H
          return <g key={t}><line x1={22} x2={W + 24} y1={y} y2={y} stroke="#eee" /><text x={0} y={y + 4} fontSize="10" fill="#9d9fa3">{t}</text></g>
        })}
        {data.map((d, i) => {
          const x = 24 + i * step + (step - bw) / 2
          let y = 6 + H
          const seg = (v: number, color: string) => {
            if (!v) return null
            const h = (v / max) * H
            y -= h
            return <rect key={color} x={x} y={y} width={bw} height={h} rx={3} fill={color}><title>{`${d.label}: ${v}`}</title></rect>
          }
          return (
            <g key={d.month}>
              {seg(d.renewed, '#38C793')}{seg(d.lapsed, '#FF453A')}{seg(d.upcoming, '#9CC8FB')}
              <text x={x + bw / 2} y={H + 22} fontSize="9.5" textAnchor="middle" fill="#5d5e5f">{d.label.split(' ')[0]}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function Donut({ items }: { items: ReportData['byCategory'] }) {
  const total = items.reduce((s, x) => s + x.premium, 0)
  if (!total) return (
    <EmptyState compact illustration="reports" title="No policies in force">
      Add clients and policies to see premium by category.
    </EmptyState>
  )
  const R = 52, C = 2 * Math.PI * R
  let off = 0
  return (
    <div className="donut-wrap">
      <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="Premium by category">
        <circle cx="70" cy="70" r={R} fill="none" stroke="#f2f2f4" strokeWidth="20" />
        {items.map((x, i) => {
          const len = (x.premium / total) * C
          const el = <circle key={x.name} cx="70" cy="70" r={R} fill="none" stroke={CAT_COLORS[i % CAT_COLORS.length]} strokeWidth="20"
            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 70 70)"><title>{`${x.name}: ${x.share}%`}</title></circle>
          off += len
          return el
        })}
        <text x="70" y="66" textAnchor="middle" fontSize="11" fill="#5d5e5f">Total</text>
        <text x="70" y="84" textAnchor="middle" fontSize="15" fontWeight="600" fill="#1a1a1a">{inrShort(total)}</text>
      </svg>
      <div className="donut-legend">
        {items.map((x, i) => (
          <div key={x.name}><i style={{ background: CAT_COLORS[i % CAT_COLORS.length] }} /><span className="grow">{x.name}</span><b>{x.share}%</b></div>
        ))}
      </div>
    </div>
  )
}

function CustomRange({ initial, onApply, onClose }: { initial: { from: string; to: string }; onApply: (v: { from: string; to: string }) => void; onClose: () => void }) {
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)
  return (
    <Sheet title="Custom range" onClose={onClose}>
      <div className="form" style={{ padding: 0 }}>
        <div className="row2">
          <div className="field"><label>From</label><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="field"><label>To</label><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        </div>
        <button className="btn btn-primary" disabled={!from || !to || to < from} onClick={() => onApply({ from, to })}>Apply</button>
      </div>
    </Sheet>
  )
}
