import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { FamilyCard } from './Families'
import { api, downloadFile } from '../api'
import { dmy, formatMobile, MONTHS, POLICY_TYPES, relationLabel, typeLabel, typeSlug, typesFromParam } from '../format'
import type { Agency, Client, ClientFamily, Policy, PolicyType } from '../types'
import {
  AgencyLogo, Check, NavHeader, PolicyIcon, Popover, SearchBar, Sheet, Spinner, StickyChrome, TopHeader, WhatsAppIcon, toast, useAsync,
} from '../ui'
import { EmptyState } from '../components/EmptyState'
import { AddPolicySheet } from '../components/AddPolicySheet'
import { useRenewalFlows } from '../components/RenewalFlows'
import { setScanHandoff } from '../scanHandoff'

const SORTS = [
  { value: 'CLIENT_NAME_ASC', label: 'Client Name (A-Z)' },
  { value: 'CLIENT_NAME_DESC', label: 'Client Name (Z-A)' },
  { value: 'POLICY_LATEST', label: 'Policy (Latest)' },
  { value: 'POLICY_OLDEST', label: 'Policy (Oldest)' },
]

function fyOptions() {
  const now = new Date()
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  return [0, 1, 2].map((i) => {
    const y = (startYear - i) % 100
    const n = (y + 1) % 100
    const p = (v: number) => String(v).padStart(2, '0')
    return { value: `FY_${p(y)}_${p(n)}`, label: `F.Y. ${p(y)}-${p(n)}` }
  })
}

/* ------------------------------------------------------------------ Clients list */
export function ClientsList() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const [debounced, setDebounced] = useState(q)
  const [month, setMonth] = useState<number | null>(null)
  const [fy, setFy] = useState<string | null>(null)
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null)
  const [sort, setSort] = useState('POLICY_LATEST')
  const [pop, setPop] = useState<'month' | 'sort' | 'type' | null>(null)
  const [sheet, setSheet] = useState(false)
  const [addClient, setAddClient] = useState(false)
  const [familyId, setFamilyId] = useState<string | null>(params.get('familyId'))
  const [familyName] = useState<string | null>(params.get('familyName'))
  const types = typesFromParam(params.get('type'))
  const setTypes = (next: PolicyType[]) => {
    const p = new URLSearchParams(params)
    if (next.length) p.set('type', next.map(typeSlug).join(','))
    else p.delete('type')
    setParams(p, { replace: true })
  }
  const typeRef = useRef<HTMLButtonElement>(null)
  const typeCounts = useAsync(() => api<{ type: PolicyType; clients: number }[]>('/api/clients/policy-types'), [])
  const monthRef = useRef<HTMLButtonElement>(null)
  const sortRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250)
    return () => clearTimeout(t)
  }, [q])

  const qs = new URLSearchParams({ sort })
  if (debounced) qs.set('query', debounced)
  if (month) qs.set('month', String(month))
  if (fy) qs.set('fy', fy)
  if (custom?.from) qs.set('from', custom.from)
  if (custom?.to) qs.set('to', custom.to)
  if (familyId) qs.set('familyId', familyId)
  if (types.length) qs.set('policyType', types.join(','))
  const { data, loading } = useAsync(() => api<Client[]>(`/api/clients?${qs}`), [qs.toString()])

  const groups = useMemo(() => {
    if (!data) return []
    if (sort.startsWith('CLIENT_NAME')) return [{ key: 'All clients', items: data }]
    const m = new Map<string, Client[]>()
    for (const c of data) {
      const d = new Date(c.createdAt)
      const k = `${MONTHS[d.getMonth()]}, ${d.getFullYear()}`
      m.set(k, [...(m.get(k) || []), c])
    }
    return [...m.entries()].map(([key, items]) => ({ key, items }))
  }, [data, sort])

  const monthLabel = month ? MONTHS[month - 1].slice(0, 3) : fy ? fyOptions().find((f) => f.value === fy)?.label : custom ? 'Custom' : 'Month'
  const filterActive = !!(fy || custom || month || types.length)

  return (
    <>
      <StickyChrome>
      <TopHeader title="Clients" />
      <SearchBar value={q} onChange={setQ} trailing={
        <button type="button" className={`square-btn${filterActive ? ' active' : ''}`} aria-label="Filters" onClick={() => setSheet(true)}>
          <Icon name="filter-linear" size={20} />
        </button>
      } />
      <div className="chips">
        <button ref={typeRef} className={`chip${types.length ? ' outline-selected' : ''}`} data-testid="type-chip" onClick={() => setPop('type')}>
          {types.length ? `Policy Type · ${types.length}` : 'Policy Type'} <Icon name="alt-arrow-down-linear" size={16} />
        </button>
        {types.map((t) => (
          <button key={t} className="chip outline-selected type-filter-chip" data-type={t} aria-label={`Remove ${typeLabel(t)} filter`} onClick={() => setTypes(types.filter((x) => x !== t))}>
            <PolicyIcon type={t} size={15} active /> {typeLabel(t)} <Icon name="close-circle-linear" size={14} />
          </button>
        ))}
        <button ref={monthRef} className={`chip${month || fy || custom ? ' outline-selected' : ''}`} onClick={() => setPop('month')}>
          {monthLabel} <Icon name="alt-arrow-down-linear" size={16} />
        </button>
        <button ref={sortRef} className={`chip${sort !== 'POLICY_LATEST' ? ' outline-selected' : ''}`} onClick={() => setPop('sort')}>
          {sort === 'POLICY_LATEST' ? 'Sort By' : SORTS.find((s) => s.value === sort)?.label} <Icon name="alt-arrow-down-linear" size={16} />
        </button>
        <button className="chip" onClick={() => nav('/families')}><Icon name="users-group-rounded-linear" size={15} /> Families</button>
        {familyId && <button className="chip outline-selected" onClick={() => setFamilyId(null)}>{familyName || 'Family'} <Icon name="close-circle-linear" size={14} /></button>}
        {(filterActive || sort !== 'POLICY_LATEST') && (
          <button className="chip" onClick={() => { setMonth(null); setFy(null); setCustom(null); setSort('POLICY_LATEST'); setTypes([]) }}>
            <Icon name="close-circle-linear" size={14} /> Clear
          </button>
        )}
      </div>
      </StickyChrome>

      {loading && !data ? <Spinner /> : data && data.length === 0 ? (
        debounced || filterActive || familyId ? (
          <EmptyState
            illustration="search"
            title="No clients found"
            action={{
              label: debounced && !filterActive && !familyId ? 'Clear search' : 'Clear filters',
              onClick: () => {
                setQ('')
                setMonth(null)
                setFy(null)
                setCustom(null)
                setTypes([])
                setFamilyId(null)
              },
            }}
          >
            We couldn’t find any clients that match. Try a different name, or clear the search and filters.
          </EmptyState>
        ) : (
          <EmptyState
            illustration="clients"
            title="No clients yet"
            action={{ label: 'Add a client', onClick: () => setAddClient(true) }}
          >
            Add your first client to start tracking policies and renewals in one place.
          </EmptyState>
        )
      ) : (
        groups.map((g) => (
          <div key={g.key}>
            <div className="group-header"><span>{g.key}</span><span>{g.items.length}</span></div>
            <div className="list">
              {g.items.map((c) => (
                <div key={c.id} className="row" role="button" tabIndex={0} onClick={() => nav(`/clients/${c.id}`)}>
                  <span className="initials">{c.initials}</span>
                  <span className="grow">
                    <div className="title">{c.fullName}</div>
                    <div className="meta">
                      {c.policyCount} {c.policyCount === 1 ? 'policy' : 'policies'}
                      {c.mobile && (<><span className="dot" /> {formatMobile(c.mobile)}</>)}
                      {c.familyName && (<><span className="dot" /> <span className="fam-meta"><Icon name="users-group-rounded-linear" size={12} /> {c.familyName.replace(/ family$/i, '')}</span></>)}
                    </div>
                  </span>
                  {c.mobile && (
                    <a className="icon-circle" href={`tel:${c.mobile}`} onClick={(e) => e.stopPropagation()} aria-label={`Call ${c.fullName}`}>
                      <Icon name="phone-linear" size={18} />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))
      )}
      <button className="fab" aria-label="Add client" onClick={() => setAddClient(true)}><Icon name="add-linear" size={28} /></button>

      {pop === 'month' && (
        <Popover anchor={monthRef.current} onClose={() => setPop(null)} width={180}>
          {MONTHS.map((m, i) => (
            <button key={m} className="opt" onClick={() => { setMonth(month === i + 1 ? null : i + 1); setFy(null); setCustom(null); setPop(null) }}>
              <Check on={month === i + 1} /> {m}
            </button>
          ))}
          <div className="sec">FINANCIAL YEAR</div>
          {fyOptions().slice(0, 2).map((f) => (
            <button key={f.value} className="opt" onClick={() => { setFy(fy === f.value ? null : f.value); setMonth(null); setCustom(null); setPop(null) }}>
              <Check on={fy === f.value} /> {f.label}
            </button>
          ))}
        </Popover>
      )}
      {pop === 'type' && (
        <Popover anchor={typeRef.current} onClose={() => setPop(null)} width={230}>
          <div className="sec">POLICY TYPE</div>
          {POLICY_TYPES.map((t) => {
            const on = types.includes(t.value)
            const n = typeCounts.data?.find((x) => x.type === t.value)?.clients
            return (
              <button key={t.value} className="opt" role="menuitemcheckbox" aria-checked={on}
                onClick={() => setTypes(on ? types.filter((x) => x !== t.value) : [...types, t.value])}>
                <Check on={on} /> <PolicyIcon type={t.value} size={16} active={on} /> <span className="grow">{t.label}</span>
                {n !== undefined && <span className="hint">{n}</span>}
              </button>
            )
          })}
          {types.length > 0 && <button className="opt link-opt" onClick={() => { setTypes([]); setPop(null) }}>Clear policy types</button>}
        </Popover>
      )}
      {pop === 'sort' && (
        <Popover anchor={sortRef.current} onClose={() => setPop(null)} width={200}>
          {SORTS.map((s) => (
            <button key={s.value} className="opt" onClick={() => { setSort(s.value); setPop(null) }}>
              <Check on={sort === s.value} /> {s.label}
            </button>
          ))}
        </Popover>
      )}
      {sheet && (
        <FilterSheet
          initial={{ fy, custom, sort, types }}
          counts={typeCounts.data || []}
          onClose={() => setSheet(false)}
          onApply={(v) => { setFy(v.fy); setCustom(v.custom); setSort(v.sort); setTypes(v.types); if (v.fy || v.custom) setMonth(null); setSheet(false) }}
        />
      )}
      {addClient && <AddPolicySheet onClose={() => setAddClient(false)} />}
    </>
  )
}

type FilterValue = { fy: string | null; custom: { from: string; to: string } | null; sort: string; types: PolicyType[] }
function FilterSheet({ initial, counts, onApply, onClose }: {
  initial: FilterValue; counts: { type: PolicyType; clients: number }[]; onApply: (v: FilterValue) => void; onClose: () => void
}) {
  const [types, setTypes] = useState<PolicyType[]>(initial.types)
  const [fy, setFy] = useState(initial.fy)
  const [custom, setCustom] = useState(initial.custom)
  const [sort, setSort] = useState(initial.sort)
  const fys = fyOptions().slice(0, 2)
  return (
    <Sheet title="More Filters" onClose={onClose}
      right={<button className="link-btn" onClick={() => { setFy(null); setCustom(null); setSort('POLICY_LATEST'); setTypes([]) }}>Clear All</button>}>
      <div className="sheet-section">POLICY TYPE <span className="hint">select one or more</span></div>
      <div className="pills" data-testid="policy-type-pills">
        {POLICY_TYPES.map((t) => {
          const on = types.includes(t.value)
          const n = counts.find((x) => x.type === t.value)?.clients
          return (
            <button key={t.value} className={`pill${on ? ' selected' : ''}`} aria-pressed={on}
              onClick={() => setTypes(on ? types.filter((x) => x !== t.value) : [...types, t.value])}>
              <PolicyIcon type={t.value} size={18} active={on} /> {t.label}{n !== undefined ? <span className="pill-count">{n}</span> : null}
            </button>
          )
        })}
      </div>
      <div className="sheet-section">DATE</div>
      <div className="pills">
        {fys.map((f) => (
          <button key={f.value} className={`pill${fy === f.value ? ' selected' : ''}`} onClick={() => { setFy(f.value); setCustom(null) }}>
            {f.label.replace('F.Y.', 'FY')}
          </button>
        ))}
        <button className={`pill${custom ? ' selected' : ''}`} onClick={() => { setCustom(custom || { from: '', to: '' }); setFy(null) }}>Custom</button>
      </div>
      {custom && (
        <div className="row2" style={{ marginTop: 12 }}>
          <div className="field"><label>From</label><input className="input" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></div>
          <div className="field"><label>To</label><input className="input" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></div>
        </div>
      )}
      <div className="sheet-section">SORT</div>
      <div className="row2">
        {SORTS.map((s) => (
          <button key={s.value} className={`pill${sort === s.value ? ' selected' : ''}`} style={{ justifyContent: 'center' }} onClick={() => setSort(s.value)}>
            {s.value === 'POLICY_LATEST' && <Icon name="arrow-down-linear" size={14} />}
            {s.value === 'POLICY_OLDEST' && <Icon name="arrow-up-linear" size={14} />}
            {s.label}
          </button>
        ))}
      </div>
      <button className="btn btn-primary" style={{ marginTop: 24 }} onClick={() => onApply({ fy, custom, sort, types })}>Apply</button>
    </Sheet>
  )
}


function DetailAction({ href, label, disabled, external, children }: {
  href?: string; label: string; disabled?: boolean; external?: boolean; children: ReactNode
}) {
  const inner = (<><span className="cdetail-action-ic">{children}</span>{label}</>)
  if (disabled || !href) return <span className="cdetail-action disabled" aria-disabled="true">{inner}</span>
  return <a className="cdetail-action" href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>{inner}</a>
}

/* ------------------------------------------------------------------ Client details */
export function policyYear(p: Policy) {
  if (p.termYear) return p.termYear
  const d = p.expiryDate || p.startDate
  return d ? Number(String(d).slice(0, 4)) : null
}

function renewalDueLabel(iso?: string | null) {
  if (!iso) return 'Renewal due'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const mon = dt.toLocaleDateString('en-GB', { month: 'short' })
  return `Renewal due ${String(dt.getDate()).padStart(2, '0')} ${mon}`
}

export function ClientDetails() {
  const { id } = useParams()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { data, loading, reload } = useAsync(() => api<{ client: Client; policies: Policy[]; family?: ClientFamily }>(`/api/clients/${id}`), [id])
  const flows = useRenewalFlows(reload)
  const [active, setActive] = useState<Policy | null>(null)
  const [addPolicy, setAddPolicy] = useState(false)
  const [year, setYear] = useState<number | 'all' | undefined>(undefined)
  const focusPolicyId = Number(params.get('policyId') || 0) || null
  const fromRenewal = params.get('renewal') === '1'
  useEffect(() => { setYear(undefined) }, [id])
  useEffect(() => {
    if (!data || year !== undefined) return
    const policies = data.policies
    if (focusPolicyId) {
      const fp = policies.find((p) => p.id === focusPolicyId)
      if (fp) { setYear(policyYear(fp) ?? 'all'); return }
    }
    const years = [...new Set(policies.map(policyYear).filter((y): y is number => y != null))].sort((a, b) => b - a)
    const latest = years[0]
    if (latest && policies.filter((p) => policyYear(p) === latest).every((p) => p.awaitingDetails)) setYear(latest)
    else setYear('all')
  }, [data, year, focusPolicyId])
  const fileRef = useRef<HTMLInputElement>(null)
  const uploadFor = useRef<Policy | null>(null)

  if (loading && !data) return (<><NavHeader title="Client Details" /><Spinner /></>)
  if (!data) return (<><NavHeader title="Client Details" /><EmptyState illustration="missing" title="Client not found" action={{ label: 'Back to clients', onClick: () => nav('/clients') }}>This record may have been removed, or the link may be out of date.</EmptyState></>)
  const { client, policies } = data
  const years = [...new Set(policies.map(policyYear).filter((y): y is number => y != null))].sort((a, b) => b - a)
  const selectedYear = year ?? 'all'
  const visible = selectedYear === 'all' ? policies : policies.filter((p) => policyYear(p) === selectedYear)
  const showYearPills = years.length > 1
  const pendingOnly = visible.length > 0 && visible.every((p) => p.awaitingDetails)
  const pending = pendingOnly ? visible[0] : null
  const bannerPolicy = fromRenewal && focusPolicyId
    ? policies.find((p) => p.id === focusPolicyId && p.status !== 'RENEWED' && p.status !== 'LAPSED')
    : undefined
  const digits = client.mobile ? client.mobile.replace(/\D/g, '') : ''
  const intl = digits.length === 10 ? '91' + digits : digits
  const tel = digits ? `tel:${client.mobile}` : undefined
  const sms = digits ? `sms:+${intl}` : undefined
  const wa = digits ? `https://wa.me/${intl}` : undefined
  const mail = client.email ? `mailto:${client.email}` : undefined

  const pickUpload = (p: Policy) => {
    uploadFor.current = p
    fileRef.current?.click()
  }
  const doUpload = async (f?: File) => {
    const p = uploadFor.current
    if (!f || !p) return
    if (p.awaitingDetails) {
      setScanHandoff({ file: f, clientId: client.id, policyId: p.id })
      nav('/scan')
      return
    }
    const fd = new FormData()
    fd.append('file', f)
    try {
      await api(`/api/policies/${p.id}/document`, { form: fd })
      toast('Policy copy uploaded')
      reload()
    } catch (e: any) {
      toast(e.message, true)
    }
  }
  const download = (p: Policy) => downloadFile(`/api/policies/${p.id}/document`, p.documentName || 'policy.pdf').catch((e) => toast(e.message, true))
  const renew = async (p: Policy) => {
    await flows.markRenewed(p)
    setActive(null)
  }
  const remove = async (p: Policy) => {
    if (!confirm(`Delete ${p.productName || typeLabel(p.policyType)}?`)) return
    await api(`/api/policies/${p.id}`, { method: 'DELETE' })
    toast('Policy deleted')
    setActive(null)
    reload()
  }

  return (
    <>
      <div className="cdetail-wrap">
      <NavHeader title="Client Details" right={<button className="pill-btn" onClick={() => nav(`/clients/${client.id}/edit`)}>Edit</button>} />
      <div className="cdetail">
        <div className="cdetail-hero">
          <span className="initials lg">{client.initials}</span>
          <h3>{client.fullName}</h3>
        </div>
        <div className="cdetail-actions" data-testid="cdetail-actions">
          <DetailAction href={tel} label="Call" disabled={!digits}><Icon name="phone-linear" size={28} /></DetailAction>
          <DetailAction href={sms} label="Message" disabled={!digits}><Icon name="chat-round-line-linear" size={28} /></DetailAction>
          <DetailAction href={wa} label="WhatsApp" disabled={!digits} external><WhatsAppIcon size={28} /></DetailAction>
          <DetailAction href={mail} label="Email" disabled={!client.email}><Icon name="letter-linear" size={28} /></DetailAction>
        </div>

        {bannerPolicy && (
          <div className="renewal-banner" data-testid="renewal-due-banner">
            <div className="renewal-banner-title">{renewalDueLabel(bannerPolicy.expiryDate)}</div>
            <div className="renewal-banner-actions">
              <button type="button" className="btn btn-secondary" onClick={() => flows.openNudge(bannerPolicy)}>Send Reminder</button>
              <button type="button" className="btn btn-primary" onClick={() => flows.markRenewed(bannerPolicy)}>Mark Renewed</button>
            </div>
          </div>
        )}

        <div className="cdetail-policies">
          <div className="cdetail-policies-head">
            <h4>Policies</h4>
            <button type="button" className="cdetail-add" onClick={() => setAddPolicy(true)}>
              <Icon name="add-circle-linear" size={20} /> Add New Policy
            </button>
          </div>
          {showYearPills && (
            <div className="year-pills" data-testid="year-pills" role="tablist" aria-label="Filter policies by expiry year">
              <button type="button" role="tab" aria-selected={selectedYear === 'all'} className={`year-pill${selectedYear === 'all' ? ' selected' : ''}`} data-testid="year-pill" data-year="all" onClick={() => setYear('all')}>All Years</button>
              {years.map((y) => (
                <button type="button" role="tab" aria-selected={selectedYear === y} className={`year-pill${selectedYear === y ? ' selected' : ''}`} data-testid="year-pill" data-year={String(y)} key={y} onClick={() => setYear(y)}>{y}</button>
              ))}
            </div>
          )}
          <div className="cdetail-policy-list">
            {visible.length === 0 || pendingOnly ? (
              <EmptyState
                compact
                illustration={policies.length === 0 ? 'policies' : pendingOnly ? 'policies' : 'search'}
                title={policies.length === 0 ? 'No policies yet' : pendingOnly ? 'No policy details yet' : 'No policies in this year'}
                action={policies.length === 0
                  ? { label: 'Add a policy', onClick: () => setAddPolicy(true) }
                  : pending && pendingOnly
                    ? { label: 'Upload policy', onClick: () => pickUpload(pending) }
                    : { label: 'See all years', onClick: () => setYear('all') }}
                secondaryAction={pending && pendingOnly
                  ? { label: 'Add details manually', onClick: () => nav(`/policies/${pending.id}/edit`) }
                  : undefined}
              >
                {policies.length === 0
                  ? 'This client doesn’t have a policy on file yet. Upload a copy or add the details yourself.'
                  : pendingOnly
                    ? 'Add the new year’s policy, or enter the details yourself.'
                    : 'No policies expire in the year you picked. Switch to All Years to see the rest.'}
              </EmptyState>
            ) : visible.map((p) => (
              p.awaitingDetails ? (
                <div key={p.id} className="cdetail-policy is-pending" data-testid="policy-row-pending">
                  <AgencyLogo agency={p.agency} />
                  <span className="grow">
                    <div className="title">{p.productName || typeLabel(p.policyType)}</div>
                    <div className="meta">New term — add the details</div>
                  </span>
                  <button className="cdetail-dl" aria-label="Upload policy copy" onClick={() => pickUpload(p)}>
                    <Icon name="upload-minimalistic-linear" size={20} />
                  </button>
                </div>
              ) : (
              <div key={p.id} className="cdetail-policy" data-testid="policy-row" role="button" tabIndex={0} onClick={() => setActive(p)} onKeyDown={(e) => e.key === 'Enter' && setActive(p)}>
                <AgencyLogo agency={p.agency} />
                <span className="grow">
                  <div className="title">{p.productName || typeLabel(p.policyType)}</div>
                  <div className="meta">
                    <PolicyIcon type={p.policyType} size={16} /> {typeLabel(p.policyType)}
                    <span className="dot" /> Expiry on {dmy(p.expiryDate)}
                  </div>
                  {p.status !== 'ACTIVE' && (
                    <div className="cdetail-policy-tags">
                        <span className={`status-tag ${p.status}`}>
                          {p.status === 'EXPIRING' ? (p.daysLeft === 0 ? 'Due today' : `${p.daysLeft} ${p.daysLeft === 1 ? 'day' : 'days'} left`) : p.status === 'EXPIRED' ? 'Expired' : p.status === 'LAPSED' ? 'Lapsed' : 'Renewed'}
                        </span>
                    </div>
                  )}
                </span>
                {p.hasDocument ? (
                  <button className="cdetail-dl" aria-label="Download policy copy" onClick={(e) => { e.stopPropagation(); download(p) }}>
                    <Icon name="download-minimalistic-linear" size={20} />
                  </button>
                ) : (
                  <button className="cdetail-dl" aria-label="Upload policy copy" title="Upload policy copy" onClick={(e) => { e.stopPropagation(); pickUpload(p) }}>
                    <Icon name="upload-minimalistic-linear" size={20} />
                  </button>
                )}
              </div>
              )
            ))}
          </div>
        </div>

        <div className="cdetail-family">
          <FamilyCard client={client} family={data.family} onChange={reload} />
        </div>
      </div>
      </div>
      <input ref={fileRef} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,image/*,application/pdf" onChange={(e) => { doUpload(e.target.files?.[0]); e.target.value = '' }} />

      {active && (
        <Sheet title={active.productName || typeLabel(active.policyType)} onClose={() => setActive(null)}>
          <div className="hint" style={{ marginBottom: 8, textAlign: 'center' }}>
            {active.agency.shortName || active.agency.name} • {active.policyNumber || 'No policy no.'} • {dmy(active.startDate)} – {dmy(active.expiryDate)}
            {active.premium ? ` • ₹${Number(active.premium).toLocaleString('en-IN')}` : ''}
            {active.sumInsured ? ` • Cover ₹${Number(active.sumInsured).toLocaleString('en-IN')}` : ''}
            {active.membersCovered && <div style={{ marginTop: 4 }}>Covers: {active.membersCovered}</div>}
          </div>
          {active.hasDocument && <button className="sheet-action" onClick={() => download(active)}><Icon name="download-minimalistic-linear" size={20} /> Download policy copy</button>}
          <button className="sheet-action" onClick={() => { pickUpload(active); setActive(null) }}><Icon name="upload-minimalistic-linear" size={20} /> {active.hasDocument ? 'Replace' : 'Upload'} policy copy</button>
          {active.status !== 'RENEWED' && <button className="sheet-action" onClick={() => { flows.openNudge(active); setActive(null) }}><Icon name="plain-linear" size={20} /> Send renewal nudge</button>}
          {active.status !== 'RENEWED' && active.status !== 'LAPSED' && <button className="sheet-action" onClick={() => renew(active)}><Icon name="refresh-linear" size={20} /> Mark as renewed</button>}
          <button className="sheet-action" onClick={() => nav(`/reminders/new?clientId=${client.id}&policyId=${active.id}&title=${encodeURIComponent(`Renewal: ${client.fullName} – ${active.productName || typeLabel(active.policyType)}`)}`)}>
            <Icon name="bell-linear" size={20} /> Set reminder
          </button>
          <button className="sheet-action" onClick={() => nav(`/policies/${active.id}/edit`)}><Icon name="pen-linear" size={20} /> Edit policy</button>
          <button className="sheet-action danger" onClick={() => remove(active)}><Icon name="trash-bin-trash-linear" size={20} /> Delete policy</button>
        </Sheet>
      )}
      {addPolicy && <AddPolicySheet clientId={client.id} onClose={() => setAddPolicy(false)} />}
      {flows.ui}
    </>
  )
}

/* ------------------------------------------------------------------ Policy fields */
export type PolicyDraft = {
  policyType: PolicyType | ''
  agencyId: string
  productName: string
  policyNumber: string
  startDate: string
  expiryDate: string
  premium: string
  sumInsured: string
  membersCovered?: string
  file?: File | null
}
export const emptyPolicy = (): PolicyDraft => ({ policyType: '', agencyId: '', productName: '', policyNumber: '', startDate: '', expiryDate: '', premium: '', sumInsured: '' })

function useAgencies() {
  return useAsync(() => api<Agency[]>('/api/agencies'), []).data || []
}

function PolicyFields({ value, onChange, agencies }: { value: PolicyDraft; onChange: (v: PolicyDraft) => void; agencies: Agency[] }) {
  const set = (k: keyof PolicyDraft, v: string) => {
    const next = { ...value, [k]: v }
    if (k === 'startDate' && v && !value.expiryDate) {
      const d = new Date(v)
      d.setFullYear(d.getFullYear() + 1)
      d.setDate(d.getDate() - 1)
      next.expiryDate = d.toISOString().slice(0, 10)
    }
    onChange(next)
  }
  return (
    <>
      <div className="field">
        <span className="label">Policy Type<span className="req">*</span></span>
        <div className="pills">
          {POLICY_TYPES.map((t) => (
            <button type="button" key={t.value} className={`pill${value.policyType === t.value ? ' selected' : ''}`} onClick={() => set('policyType', t.value)}>
              <PolicyIcon type={t.value} size={18} /> {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label>Agency<span className="req">*</span></label>
        <select className="input" required value={value.agencyId} onChange={(e) => set('agencyId', e.target.value)}>
          <option value="" disabled>Select Agency</option>
          {agencies.map((a) => <option key={a.id} value={a.id}>{a.shortName || a.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label>Policy Name</label>
        <input className="input" value={value.productName} onChange={(e) => set('productName', e.target.value)} placeholder="e.g. Care Supreme" />
      </div>
      <div className="field">
        <label>Policy No.</label>
        <input className="input" value={value.policyNumber} onChange={(e) => set('policyNumber', e.target.value)} placeholder="Policy number" />
      </div>
      <div className="row2">
        <div className="field"><label>Policy Start Date</label><input className="input" type="date" value={value.startDate} onChange={(e) => set('startDate', e.target.value)} /></div>
        <div className="field"><label>Expiry Date<span className="req">*</span></label><input className="input" type="date" value={value.expiryDate} onChange={(e) => set('expiryDate', e.target.value)} /></div>
      </div>
      <div className="row2">
        <div className="field">
          <label>Premium (₹)</label>
          <input className="input" inputMode="decimal" value={value.premium} onChange={(e) => set('premium', e.target.value.replace(/[^\d.]/g, ''))} placeholder="Optional" />
        </div>
        <div className="field">
          <label>Sum Insured (₹)</label>
          <input className="input" inputMode="decimal" value={value.sumInsured} onChange={(e) => set('sumInsured', e.target.value.replace(/[^\d.]/g, ''))} placeholder="Optional" />
        </div>
      </div>
    </>
  )
}

const policyValid = (p: PolicyDraft) => !!(p.policyType && p.agencyId && p.expiryDate)
const policyBody = (p: PolicyDraft) => ({
  policyType: p.policyType, agencyId: Number(p.agencyId), productName: p.productName || null, policyNumber: p.policyNumber || null,
  startDate: p.startDate || null, expiryDate: p.expiryDate || null, premium: p.premium ? Number(p.premium) : null,
  sumInsured: p.sumInsured ? Number(p.sumInsured) : null, membersCovered: p.membersCovered || null,
})

async function uploadPolicyDoc(policyId: number, file: File) {
  const fd = new FormData()
  fd.append('file', file)
  await api(`/api/policies/${policyId}/document`, { form: fd })
}

function UploadExtract({ onExtract, autoOpen }: { onExtract: (fields: Record<string, any>, file: File) => void; autoOpen?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [fileName, setFileName] = useState<string | null>(null)
  useEffect(() => {
    if (autoOpen) setTimeout(() => ref.current?.click(), 300)
  }, [autoOpen])
  const pick = async (f?: File) => {
    if (!f) return
    setBusy(true)
    setFileName(f.name)
    try {
      const fd = new FormData()
      fd.append('file', f)
      const r = await api<Record<string, any>>('/api/policies/extract', { form: fd })
      onExtract(r, f)
      toast(r.fieldsFound > 0 ? `Filled ${r.fieldsFound} field(s) from the document. Please review.` : 'Couldn’t read details from this file; it will be attached as the policy copy.')
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className="upload-zone" onClick={() => ref.current?.click()}>
        <Icon name="upload-minimalistic-linear" size={28} style={{ color: "#007AFF" }} />
        <b>{busy ? 'Reading document…' : fileName ? fileName : 'Upload Document & Extract Details'}</b>
        <span>{fileName ? 'Attached as the policy copy. Tap to replace.' : 'Upload Document and it extracts policy details and automatically fills the client details'}</span>
      </button>
      <input ref={ref} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
    </>
  )
}

/* ------------------------------------------------------------------ Add / edit client */
export function ClientForm() {
  const { id } = useParams()
  const editing = !!id
  const nav = useNavigate()
  const agencies = useAgencies()
  const [fullName, setFullName] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [dob, setDob] = useState('')
  const [address, setAddress] = useState('')
  const [policies, setPolicies] = useState<PolicyDraft[]>([emptyPolicy()])
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const scanRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!editing) return
    api<{ client: Client }>(`/api/clients/${id}`).then(({ client }) => {
      setFullName(client.fullName)
      setMobile(client.mobile || '')
      setEmail(client.email || '')
      setDob(client.dob || '')
      setAddress(client.address || '')
    })
  }, [id, editing])

  const save = async () => {
    setTried(true)
    if (!fullName.trim()) return toast('Name is required', true)
    if (!editing && !policies.every(policyValid)) return toast('Each policy needs a type, agency and expiry date', true)
    setBusy(true)
    try {
      if (editing) {
        await api(`/api/clients/${id}`, { method: 'PUT', body: { fullName, mobile, email: email || null, dob: dob || null, address: address || null } })
        toast('Client updated')
        nav(`/clients/${id}`, { replace: true })
      } else {
        const r = await api<{ client: Client; policies: Policy[] }>('/api/clients', {
          body: { fullName, mobile: mobile || null, email: email || null, dob: dob || null, address: address || null, policies: policies.map(policyBody) },
        })
        // attach uploaded documents to the matching new policies (same order)
        const created = [...r.policies].sort((a, b) => a.id - b.id)
        await Promise.all(policies.map((p, i) => (p.file && created[i] ? uploadPolicyDoc(created[i].id, p.file) : null)))
        toast('Client added')
        nav(`/clients/${r.client.id}`, { replace: true })
      }
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    if (!confirm('Delete this client and all their policies?')) return
    await api(`/api/clients/${id}`, { method: 'DELETE' })
    toast('Client deleted')
    nav('/clients', { replace: true })
  }

  return (
    <>
      <NavHeader title={editing ? 'Edit Client' : 'Add Client'} />
      <div className="form">
        {!editing && (
          <>
            <button type="button" className="upload-zone" onClick={() => scanRef.current?.click()}>
              <Icon name="scanner-linear" size={28} style={{ color: "#007AFF" }} />
              <b>Scan a policy copy</b>
              <span>Upload a PDF or photo. We read the client and policy details, you review them, then save.</span>
            </button>
            <input
              ref={scanRef}
              type="file"
              hidden
              accept="image/*,application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                setScanHandoff({ file })
                nav('/scan')
              }}
            />
          </>
        )}
        <div className="field">
          <label>Name<span className="req">*</span></label>
          <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Client’s full name" />
          {tried && !fullName.trim() && <span className="error-text">The input is invalid</span>}
        </div>
        <div className="field">
          <label>Mobile No. (optional)</label>
          <input className="input" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/[^\d+]/g, ''))} placeholder="10 digit mobile" />
        </div>
        <div className="field">
          <label>Email (optional)</label>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
        </div>
        <div className="field">
          <label>Date of Birth (optional)</label>
          <input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
        </div>
        <div className="field">
          <label>Address (optional)</label>
          <textarea className="input" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Flat, building, area, city, PIN" />
        </div>
        {!editing && policies.map((p, i) => (
          <div key={i} className={policies.length > 1 ? 'policy-block' : ''} style={policies.length > 1 ? undefined : { display: 'contents' }}>
            {policies.length > 1 && (
              <div className="policy-block-head">
                Policy {i + 1}
                <button type="button" className="icon-circle" aria-label="Remove policy" onClick={() => setPolicies(policies.filter((_, j) => j !== i))}><Icon name="close-circle-linear" size={16} /></button>
              </div>
            )}
            <PolicyFields value={p} agencies={agencies} onChange={(v) => setPolicies(policies.map((x, j) => (j === i ? v : x)))} />
          </div>
        ))}
        {editing && <button type="button" className="btn btn-danger" onClick={remove}><Icon name="trash-bin-trash-linear" size={18} /> Delete client</button>}
      </div>
      <div className="bottom-cta">
        {!editing && <button className="btn btn-secondary" onClick={() => setPolicies([...policies, emptyPolicy()])}>Add More Policies</button>}
        <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : editing ? 'Save' : 'Add'}</button>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ Add / edit single policy */
export function PolicyForm() {
  const { clientId, policyId } = useParams()
  const nav = useNavigate()
  const agencies = useAgencies()
  const [p, setP] = useState<PolicyDraft>(emptyPolicy())
  const [owner, setOwner] = useState<number | null>(clientId ? Number(clientId) : null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!policyId) return
    api<Policy>(`/api/policies/${policyId}`).then((x) => {
      setOwner(x.clientId)
      setP({
        policyType: x.policyType, agencyId: String(x.agency.id), productName: x.productName || '', policyNumber: x.policyNumber || '',
        startDate: x.startDate || '', expiryDate: x.expiryDate || '', premium: x.premium ? String(x.premium) : '',
        sumInsured: x.sumInsured ? String(x.sumInsured) : '', membersCovered: x.membersCovered || '',
      })
    })
  }, [policyId])

  const save = async () => {
    if (!policyValid(p)) return toast('Policy type, agency and expiry date are required', true)
    setBusy(true)
    try {
      const saved = policyId
        ? await api<Policy>(`/api/policies/${policyId}`, { method: 'PUT', body: policyBody(p) })
        : await api<Policy>(`/api/clients/${clientId}/policies`, { body: policyBody(p) })
      if (p.file) await uploadPolicyDoc(saved.id, p.file)
      toast(policyId ? 'Policy updated' : 'Policy added')
      nav(`/clients/${owner ?? saved.clientId}`, { replace: true })
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <NavHeader title={policyId ? 'Edit Policy' : 'Add New Policy'} />
      <div className="form">
        <UploadExtract onExtract={(f, file) => setP((cur) => ({
          ...cur, file,
          policyType: f.policyType || cur.policyType, agencyId: f.agencyId ? String(f.agencyId) : cur.agencyId,
          policyNumber: f.policyNumber || cur.policyNumber, startDate: f.startDate || cur.startDate, expiryDate: f.expiryDate || cur.expiryDate,
          premium: f.premium || cur.premium, sumInsured: f.sumInsured || cur.sumInsured, productName: f.productName || cur.productName,
          membersCovered: f.membersCovered || cur.membersCovered,
        }))} />
        <PolicyFields value={p} onChange={setP} agencies={agencies} />
      </div>
      <div className="bottom-cta">
        <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : policyId ? 'Save' : 'Add'}</button>
      </div>
    </>
  )
}
