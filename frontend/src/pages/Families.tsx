import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import { dmy, inr, inrShort, RELATIONS, relationLabel, surname, typeLabel } from '../format'
import type { Client, ClientFamily, Family, Policy, Relation } from '../types'
import { AgencyLogo, NavHeader, PolicyIcon, SearchBar, Sheet, Spinner, toast, useAsync } from '../ui'
import { EmptyState } from '../components/EmptyState'
import { NudgeSheet } from '../components/Nudge'
import { RenewalRow } from '../components/SwipeableRenewalRow'

function Avatars({ members, max = 4 }: { members: Client[]; max?: number }) {
  return (
    <span className="avatar-stack">
      {members.slice(0, max).map((m) => <span key={m.id} className="initials sm" title={m.fullName}>{m.initials}</span>)}
      {members.length > max && <span className="initials sm more">+{members.length - max}</span>}
    </span>
  )
}

/* ------------------------------------------------------------------ list */
export function FamiliesList() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [create, setCreate] = useState(false)
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t) }, [q])
  const { data, loading } = useAsync(() => api<Family[]>(`/api/families?query=${encodeURIComponent(debounced)}`), [debounced])
  return (
    <>
      <NavHeader title="Families" right={<button className="pill-btn" onClick={() => setCreate(true)}>New</button>} />
      <SearchBar value={q} onChange={setQ} />
      {loading && !data ? <Spinner /> : data?.length === 0 ? (
        debounced ? (
          <EmptyState
            illustration="search"
            title="No families match"
            action={{ label: 'Clear search', onClick: () => setQ('') }}
          >
            Try a different name, or clear the search to see all families.
          </EmptyState>
        ) : (
          <EmptyState
            illustration="families"
            title="No families yet"
            action={{ label: 'Add a family', onClick: () => setCreate(true) }}
          >
            Group a household (head, spouse, children, parents) to see all their policies and renewals together.
          </EmptyState>
        )
      ) : (
        <div className="px stack">
          {data?.map((f) => (
            <button key={f.id} className="family-card" onClick={() => nav(`/families/${f.id}`)}>
              <div className="fc-top">
                <span className="grow">
                  <b>{f.name}</b>
                  <span className="hint">{f.headName ? `Head: ${f.headName}` : 'No head set'}</span>
                </span>
                <Avatars members={f.members} />
              </div>
              <div className="fc-stats">
                <span><b>{f.memberCount}</b> members</span>
                <span><b>{f.policyCount}</b> policies</span>
                <span><b>{inrShort(f.totalPremium)}</b> premium</span>
                {f.upcomingRenewals > 0 && <span className="urgent"><b>{f.upcomingRenewals}</b> due soon</span>}
              </div>
            </button>
          ))}
        </div>
      )}
      {create && <CreateFamilySheet onClose={() => setCreate(false)} onDone={(id) => nav(`/families/${id}`)} />}
    </>
  )
}

function CreateFamilySheet({ onClose, onDone, head }: { onClose: () => void; onDone: (id: number) => void; head?: Client }) {
  const [name, setName] = useState(head ? `${surname(head.fullName)} family` : '')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!name.trim()) return toast('Give the family a name', true)
    setBusy(true)
    try {
      const f = await api<Family>('/api/families', { body: { name, headClientId: head?.id ?? null } })
      toast('Family created')
      onDone(f.id)
    } catch (e: any) { toast(e.message, true) } finally { setBusy(false) }
  }
  return (
    <Sheet title="New family" onClose={onClose}>
      <div className="form" style={{ padding: 0 }}>
        <div className="field"><label>Family name</label><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bamane family" /></div>
        {head && <div className="hint">{head.fullName} will be the head of the family.</div>}
        <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Creating…' : 'Create family'}</button>
      </div>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ detail */
export function FamilyView() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: f, loading, reload, setData } = useAsync(() => api<Family>(`/api/families/${id}`), [id])
  const [add, setAdd] = useState(false)
  const [member, setMember] = useState<Client | null>(null)
  const [rename, setRename] = useState(false)
  const [nudge, setNudge] = useState<Policy | null>(null)
  if (loading && !f) return (<><NavHeader title="Family" /><Spinner /></>)
  if (!f) return (<><NavHeader title="Family" /><EmptyState illustration="missing" title="Family not found" action={{ label: 'Back to families', onClick: () => nav('/families') }}>This record may have been removed, or the link may be out of date.</EmptyState></>)
  const upcoming = (f.policies || []).filter((p) => p.daysLeft !== null && p.daysLeft >= 0 && p.daysLeft <= f.leadDays && p.status !== 'RENEWED')
  const others = (f.policies || []).filter((p) => !upcoming.includes(p))

  const act = async (fn: () => Promise<Family>, msg: string) => {
    try { setData(await fn()); toast(msg) } catch (e: any) { toast(e.message, true) }
    setMember(null)
  }
  const del = async () => {
    if (!confirm(`Delete ${f.name}? Members stay as clients; only the grouping is removed.`)) return
    await api(`/api/families/${f.id}`, { method: 'DELETE' })
    toast('Family deleted')
    nav('/families', { replace: true })
  }

  return (
    <>
      <NavHeader title="Family" right={<button className="pill-btn" onClick={() => setRename(true)}>Edit</button>} />
      <div className="family-hero">
        <span className="initials lg"><Icon name="users-group-rounded-linear" size={34} /></span>
        <div className="name">{f.name}</div>
        {f.headName && <div className="hint">Head: {f.headName}</div>}
      </div>
      <div className="stat-tiles">
        <div><b>{f.memberCount}</b><span>Members</span></div>
        <div><b>{f.policyCount}</b><span>Policies</span></div>
        <div><b>{inrShort(f.totalPremium)}</b><span>Yearly premium</span></div>
        <div className={f.upcomingRenewals ? 'warn' : ''}><b>{f.upcomingRenewals}</b><span>Due in {f.leadDays}d</span></div>
      </div>

      <div className="px">
        <div className="card">
          <div className="card-head"><span>Members</span><span>{f.memberCount}</span></div>
          <div className="list">
            {f.members.map((m) => (
              <div key={m.id} className="row" role="button" tabIndex={0} onClick={() => setMember(m)}>
                <span className="initials">{m.initials}</span>
                <span className="grow">
                  <div className="title">{m.fullName}</div>
                  <div className="meta">
                    <span className={`rel-tag ${m.relation}`}>{m.id === f.headClientId && <Icon name="crown-minimalistic-linear" size={11} />} {relationLabel(m.relation) || 'Member'}</span>
                    <span className="dot" /> {m.policyCount} {m.policyCount === 1 ? 'policy' : 'policies'}
                  </div>
                </span>
                <Icon name="alt-arrow-right-linear" size={18} style={{ color: "#9d9fa3" }} />
              </div>
            ))}
          </div>
          <button className="btn-ghost card-foot" onClick={() => setAdd(true)}><Icon name="user-plus-rounded-linear" size={18} /> Add member</button>
        </div>
      </div>

      {upcoming.length > 0 && (
        <>
          <div className="section-title">Upcoming renewals</div>
          <div className="list">{upcoming.map((p) => <RenewalRow key={p.id} p={p} onClick={() => nav(`/clients/${p.clientId}`)} onNudge={setNudge} />)}</div>
        </>
      )}
      <div className="section-title">All policies</div>
      <div className="px" style={{ paddingBottom: 24 }}>
        <div className="card">
          {others.length === 0 && upcoming.length === 0 && (
            <EmptyState
              compact
              illustration="policies"
              title="No policies yet"
            >
              Policies for this family will show up here once members have them on file.
            </EmptyState>
          )}
          <div className="list">
            {[...upcoming, ...others].map((p) => (
              <div key={p.id} className="row dashed" role="button" tabIndex={0} onClick={() => nav(`/clients/${p.clientId}`)}>
                <AgencyLogo agency={p.agency} small />
                <span className="grow">
                  <div className="title">{p.productName || typeLabel(p.policyType)}</div>
                  <div className="meta">
                    <PolicyIcon type={p.policyType} size={14} /> {p.clientName.split(' ')[0]} <span className="dot" /> {p.status === 'EXPIRED' ? 'Expired' : p.status === 'LAPSED' ? 'Lapsed' : 'Expires'} {dmy(p.expiryDate)}
                  </div>
                </span>
                <span className="amount">{inr(p.premium, '')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {add && <AddMemberSheet family={f} onClose={() => setAdd(false)} onDone={(nf) => { setData(nf); setAdd(false) }} />}
      {member && (
        <Sheet title={member.fullName} onClose={() => setMember(null)}>
          <button className="sheet-action" onClick={() => nav(`/clients/${member.id}`)}><Icon name="alt-arrow-right-linear" size={20} /> Open client</button>
          <div className="sec" style={{ margin: '12px 0 6px' }}>RELATION</div>
          <div className="pills">
            {RELATIONS.map((r) => (
              <button key={r.value} className={`pill${member.relation === r.value ? ' selected' : ''}`}
                onClick={() => act(() => api<Family>(`/api/families/${f.id}/members/${member.id}`, { method: 'PUT', body: { relation: r.value } }), 'Relation updated')}>
                {r.value === 'HEAD' && <Icon name="crown-minimalistic-linear" size={14} />} {r.label}
              </button>
            ))}
          </div>
          <button className="sheet-action danger" style={{ marginTop: 12 }}
            onClick={() => act(() => api<Family>(`/api/families/${f.id}/members/${member.id}`, { method: 'DELETE' }), 'Removed from family')}>
            <Icon name="user-minus-rounded-linear" size={20} /> Remove from family
          </button>
        </Sheet>
      )}
      {rename && <RenameSheet family={f} onClose={() => setRename(false)} onDone={(nf) => { setData(nf); setRename(false) }} onDelete={del} />}
      {nudge && <NudgeSheet policy={nudge} onClose={() => setNudge(null)} onSent={reload} />}
    </>
  )
}

function RenameSheet({ family, onClose, onDone, onDelete }: { family: Family; onClose: () => void; onDone: (f: Family) => void; onDelete: () => void }) {
  const [name, setName] = useState(family.name)
  const save = async () => {
    try { onDone(await api<Family>(`/api/families/${family.id}`, { method: 'PUT', body: { name, headClientId: family.headClientId } })); toast('Saved') }
    catch (e: any) { toast(e.message, true) }
  }
  return (
    <Sheet title="Edit family" onClose={onClose}>
      <div className="form" style={{ padding: 0 }}>
        <div className="field"><label>Family name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <button className="btn btn-primary" onClick={save}><Icon name="pen-linear" size={16} /> Save</button>
        <button className="btn btn-danger" onClick={onDelete}><Icon name="trash-bin-trash-linear" size={16} /> Delete family</button>
      </div>
    </Sheet>
  )
}

export function AddMemberSheet({ family, onClose, onDone }: { family: { id: number; members: Client[] }; onClose: () => void; onDone: (f: Family) => void }) {
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [q, setQ] = useState('')
  const [pick, setPick] = useState<Client | null>(null)
  const [relation, setRelation] = useState<Relation>('SPOUSE')
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [dob, setDob] = useState('')
  const [busy, setBusy] = useState(false)
  const ids = new Set(family.members.map((m) => m.id))
  const { data } = useAsync(() => api<Client[]>(`/api/clients?sort=CLIENT_NAME_ASC&query=${encodeURIComponent(q)}`), [q])
  const save = async () => {
    if (mode === 'existing' && !pick) return toast('Pick a client', true)
    if (mode === 'new' && !name.trim()) return toast('Enter the member’s name', true)
    setBusy(true)
    try {
      const body = mode === 'existing' ? { clientId: pick!.id, relation } : { newClient: { fullName: name, mobile: mobile || null, dob: dob || null }, relation }
      const f = await api<Family>(`/api/families/${family.id}/members`, { body })
      toast('Member added')
      onDone(f)
    } catch (e: any) { toast(e.message, true) } finally { setBusy(false) }
  }
  return (
    <Sheet title="Add member" onClose={onClose}>
      <div className="segmented">
        <button className={mode === 'existing' ? 'on' : ''} onClick={() => setMode('existing')}>Existing client</button>
        <button className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>New person</button>
      </div>
      {mode === 'existing' ? (
        <>
          <input className="input" placeholder="Search clients" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 8 }} />
          <div className="pick-list">
            {data?.filter((c) => !ids.has(c.id)).slice(0, 30).map((c) => (
              <button key={c.id} className={`pick${pick?.id === c.id ? ' on' : ''}`} onClick={() => setPick(c)}>
                <span className="initials sm">{c.initials}</span>
                <span className="grow">{c.fullName}{c.familyName && <span className="hint"> • in {c.familyName}</span>}</span>
              </button>
            ))}
          </div>
          {pick?.familyName && <div className="hint" style={{ marginTop: 6 }}>{pick.fullName} will move out of {pick.familyName}.</div>}
        </>
      ) : (
        <div className="form" style={{ padding: 0, gap: 12 }}>
          <input className="input" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Full name" />
          <input className="input" placeholder="Mobile (optional)" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/[^\d+]/g, ''))} />
          <label className="label">Date of birth (optional)<input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} style={{ marginTop: 6 }} /></label>
        </div>
      )}
      <div className="sec" style={{ margin: '14px 0 6px' }}>RELATION</div>
      <div className="pills">
        {RELATIONS.map((r) => <button key={r.value} className={`pill${relation === r.value ? ' selected' : ''}`} onClick={() => setRelation(r.value)}>{r.label}</button>)}
      </div>
      <button className="btn btn-primary" style={{ marginTop: 16 }} disabled={busy} onClick={save}>{busy ? 'Adding…' : 'Add to family'}</button>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ card on client details */
export function FamilyCard({ client, family, onChange }: { client: Client; family?: ClientFamily | null; onChange: () => void }) {
  const nav = useNavigate()
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null)
  if (family) {
    const others = family.members.filter((m) => m.id !== client.id)
    return (
      <button className="family-card compact" onClick={() => nav(`/families/${family.id}`)}>
        <div className="fc-top">
          <span className="ic"><Icon name="users-group-rounded-linear" size={18} /></span>
          <span className="grow">
            <b>{family.name}</b>
            <span className="hint">{relationLabel(client.relation) || 'Member'} • {family.members.length} members • {inrShort(family.totalPremium)}/yr</span>
          </span>
          <Avatars members={others} max={3} />
          <Icon name="alt-arrow-right-linear" size={18} style={{ color: "#9d9fa3" }} />
        </div>
      </button>
    )
  }
  return (
    <>
      <div className="family-empty">
        <Icon name="users-group-rounded-linear" size={18} />
        <span className="grow">Not in a family yet</span>
        <button className="link-btn" onClick={() => setSheet('create')}><Icon name="add-linear" size={14} /> New</button>
        <button className="link-btn" onClick={() => setSheet('join')}>Add to existing</button>
      </div>
      {sheet === 'create' && <CreateFamilySheet head={client} onClose={() => setSheet(null)} onDone={() => { setSheet(null); onChange() }} />}
      {sheet === 'join' && <JoinFamilySheet client={client} onClose={() => setSheet(null)} onDone={() => { setSheet(null); onChange() }} />}
    </>
  )
}

function JoinFamilySheet({ client, onClose, onDone }: { client: Client; onClose: () => void; onDone: () => void }) {
  const { data } = useAsync(() => api<Family[]>('/api/families'), [])
  const [fid, setFid] = useState<number | null>(null)
  const [relation, setRelation] = useState<Relation>('SPOUSE')
  const save = async () => {
    if (!fid) return toast('Pick a family', true)
    try { await api(`/api/families/${fid}/members`, { body: { clientId: client.id, relation } }); toast('Added to family'); onDone() }
    catch (e: any) { toast(e.message, true) }
  }
  return (
    <Sheet title="Add to family" onClose={onClose}>
      {!data ? <Spinner /> : data.length === 0 ? (
        <EmptyState compact illustration="families" title="No families yet">
          Create a family first, then add this client to it.
        </EmptyState>
      ) : (
        <div className="pick-list">
          {data.map((f) => (
            <button key={f.id} className={`pick${fid === f.id ? ' on' : ''}`} onClick={() => setFid(f.id)}>
              <Icon name="users-group-rounded-linear" size={18} /> <span className="grow">{f.name}<span className="hint"> • {f.memberCount} members</span></span>
            </button>
          ))}
        </div>
      )}
      <div className="sec" style={{ margin: '14px 0 6px' }}>{client.fullName.split(' ')[0].toUpperCase()} IS THE…</div>
      <div className="pills">
        {RELATIONS.map((r) => <button key={r.value} className={`pill${relation === r.value ? ' selected' : ''}`} onClick={() => setRelation(r.value)}>{r.label}</button>)}
      </div>
      <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={save}>Add to family</button>
    </Sheet>
  )
}
