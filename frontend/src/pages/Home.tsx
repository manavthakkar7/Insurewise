import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import { POLICY_TYPES, typeSlug } from '../format'
import type { Policy, PolicyType } from '../types'
import { SearchBar, Spinner, StickyChrome, TopHeader, useAsync } from '../ui'
import { EmptyState } from '../components/EmptyState'
import { AddPolicySheet } from '../components/AddPolicySheet'
import { UploadPoliciesSheet } from '../components/UploadPoliciesSheet'
import { useRenewalFlows } from '../components/RenewalFlows'
import { SwipeGroup, SwipeableRenewalRow } from '../components/SwipeableRenewalRow'

type Summary = { dueToday: number; dueIn7d: number; dueInLeadWindow: number; expired: number; leadDays: number }

/** Home category row, in the Figma order. Icons are the Solar Bold Duotone marks from node 560:2298. */
const HOME_CATEGORIES: { value: PolicyType; art: string }[] = [
  { value: 'HEALTH', art: '/assets/categories/health.svg' },
  { value: 'LIFE', art: '/assets/categories/life.svg' },
  { value: 'MOTOR', art: '/assets/categories/motor.svg' },
  { value: 'TRAVEL', art: '/assets/categories/travel.svg' },
  { value: 'FIRE', art: '/assets/categories/fire.svg' },
  { value: 'WAREHOUSE', art: '/assets/categories/warehouse.svg' },
  { value: 'HOME', art: '/assets/categories/home.svg' },
  { value: 'PA', art: '/assets/categories/pa.svg' },
]

export default function Home() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [bucket, setBucket] = useState<'TODAY' | 'D7' | 'LEAD'>('D7')
  const [addSheet, setAddSheet] = useState(false)
  const [uploadSheet, setUploadSheet] = useState(false)
  const summary = useAsync(() => api<Summary>('/api/renewals/summary'), [])
  const list = useAsync(() => api<Policy[]>(`/api/renewals?bucket=${bucket}`), [bucket])
  const flows = useRenewalFlows(() => list.reload())
  const s = summary.data
  return (
    <>
      <StickyChrome>
        <TopHeader title="Home" />
        <SearchBar value={q} onChange={setQ} onSubmit={() => nav(`/clients?q=${encodeURIComponent(q)}`)} />
      </StickyChrome>
      <div className="shortcuts">
        <button className="shortcut" onClick={() => setAddSheet(true)}><Icon name="user-plus-rounded-linear" size={22} /><span>Add New<br />Clients</span></button>
        <button className="shortcut" onClick={() => setUploadSheet(true)}><Icon name="upload-minimalistic-linear" size={22} /><span>Upload<br />Policies</span></button>
        <button className="shortcut" onClick={() => nav('/reminders')}><Icon name="calendar-mark-linear" size={22} /><span>Self<br />Reminders</span></button>
      </div>

      <div className="section-title">Categories</div>
      <div className="categories">
        {HOME_CATEGORIES.map((c) => {
          const meta = POLICY_TYPES.find((p) => p.value === c.value)!
          return (
            <button key={c.value} className="category" data-type={c.value} aria-label={`${meta.label} clients`} onClick={() => nav(`/clients?type=${typeSlug(c.value)}`)}>
              <span className="ic"><img src={c.art} alt="" width={24} height={24} /></span>
              {meta.short}
            </button>
          )
        })}
      </div>

      <div className="section-title">Upcoming Renewals</div>
      <div className="buckets sticky-buckets">
        {([['TODAY', s?.dueToday, 'Due Today'], ['D7', s?.dueIn7d, 'Due in 7d'], ['LEAD', s?.dueInLeadWindow, `Due in ${s?.leadDays ?? 30}d`]] as const).map(
          ([key, count, label]) => (
            <button key={key} className={`bucket${bucket === key ? ' selected' : ''}`} onClick={() => setBucket(key)}>
              <b>{count ?? '–'}</b>
              <span>{label}</span>
            </button>
          ),
        )}
      </div>
      <div className="list swipe-list" style={{ marginTop: 8 }}>
        {list.loading && !list.data ? <Spinner /> : list.data && list.data.length === 0 ? (
          <EmptyState
            illustration="renewals"
            title="No renewals due"
            action={{ label: 'View all renewals', onClick: () => nav('/renewals') }}
          >
            Nothing is coming due in this window. We’ll surface policies here as they approach expiry.
          </EmptyState>
        ) : (
          <SwipeGroup>
            {list.data?.map((p) => (
              <SwipeableRenewalRow
                key={p.id}
                p={p}
                onOpen={() => flows.viewDetails(p)}
                onNudge={flows.openNudge}
                onMore={flows.openMore}
                onRenewed={flows.markRenewed}
              />
            ))}
          </SwipeGroup>
        )}
      </div>
      {addSheet && <AddPolicySheet onClose={() => setAddSheet(false)} />}
      {uploadSheet && <UploadPoliciesSheet onClose={() => setUploadSheet(false)} />}
      {flows.ui}
    </>
  )
}
