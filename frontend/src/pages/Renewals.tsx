import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import { POLICY_TYPES, typeLabel } from '../format'
import type { Policy, PolicyType } from '../types'
import { useAuth } from '../auth'
import { PolicyIcon, SearchBar, Sheet, Spinner, StickyChrome, TopHeader, useAsync } from '../ui'
import { EmptyState } from '../components/EmptyState'
import { useRenewalFlows } from '../components/RenewalFlows'
import { SwipeGroup, SwipeableRenewalRow } from '../components/SwipeableRenewalRow'

export default function Renewals() {
  const nav = useNavigate()
  const { settings } = useAuth()
  const lead = settings?.renewalLeadDays ?? 30
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [bucket, setBucket] = useState('LEAD')
  const [type, setType] = useState<PolicyType | ''>('')
  const [sheet, setSheet] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250)
    return () => clearTimeout(t)
  }, [q])
  const { data, loading, reload } = useAsync(
    () => api<Policy[]>(`/api/renewals?bucket=${bucket}&policyType=${type}&query=${encodeURIComponent(debounced)}`),
    [bucket, type, debounced],
  )
  const flows = useRenewalFlows(reload)
  const pills = [
    { v: 'D7', l: 'Due in 7d' },
    { v: 'LEAD', l: `Due in ${lead}d` },
    { v: 'EXPIRED', l: 'Expired' },
    { v: 'RENEWED', l: 'Renewed' },
  ]
  return (
    <>
      <StickyChrome>
      <TopHeader title="Renewals" />
      <SearchBar value={q} onChange={setQ} trailing={
        <button type="button" className={`square-btn${type ? ' active' : ''}`} aria-label="Filter by policy type" onClick={() => setSheet(true)}>
          <Icon name="filter-linear" size={20} />
        </button>
      } />
      <div className="chips">
        {pills.map((p) => (
          <button key={p.v} className={`chip${bucket === p.v ? ' selected' : ''}`} onClick={() => setBucket(p.v)}>{p.l}</button>
        ))}
        {type && <button className="chip outline-selected" onClick={() => setType('')}>{typeLabel(type)} <Icon name="close-circle-linear" size={16} /></button>}
      </div>
      </StickyChrome>

      <div className="list swipe-list">
        {loading && !data ? <Spinner /> : data?.length === 0 ? (
          debounced ? (
            <EmptyState
              illustration="search"
              title="No renewals found"
              action={{ label: 'Clear search', onClick: () => setQ('') }}
            >
              We couldn’t find any renewals that match your search. Try a different name or policy number.
            </EmptyState>
          ) : bucket === 'EXPIRED' ? (
            <EmptyState
              illustration="renewals"
              title="No expired policies"
              action={{ label: 'View all clients', onClick: () => nav('/clients') }}
            >
              Policies that expired in the last 30 days show here. Older ones are marked lapsed on the client page.
            </EmptyState>
          ) : (
            <EmptyState
              illustration="renewals"
              title="No renewals due"
              action={{ label: 'View all clients', onClick: () => nav('/clients') }}
            >
              {`Policies show up here as they come due, based on your ${lead}-day reminder window.`}
            </EmptyState>
          )
        ) : (
          <SwipeGroup>
            {data?.map((p) => (
              <SwipeableRenewalRow
                key={p.id}
                p={p}
                onOpen={() => flows.viewDetails(p)}
                onNudge={p.status === 'RENEWED' ? undefined : flows.openNudge}
                onMore={flows.openMore}
                onRenewed={flows.markRenewed}
              />
            ))}
          </SwipeGroup>
        )}
      </div>
      {flows.ui}
      {sheet && (
        <Sheet title="Policy type" onClose={() => setSheet(false)} right={<button className="link-btn" onClick={() => { setType(''); setSheet(false) }}>Clear</button>}>
          <div className="pills">
            {POLICY_TYPES.map((t) => (
              <button key={t.value} className={`pill${type === t.value ? ' selected' : ''}`} onClick={() => { setType(t.value); setSheet(false) }}>
                <PolicyIcon type={t.value} size={18} /> {t.label}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  )
}
