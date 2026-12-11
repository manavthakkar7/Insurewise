import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import { useAuth } from '../auth'
import { formatMobile } from '../format'
import { PRIVACY, PRIVACY_HEADINGS, TERMS, TERMS_HEADINGS } from '../legal'
import type { Agency, AgentAgency, Settings } from '../types'
import { AgencyLogo, NavHeader, Sheet, Spinner, Toggle, toast, useAsync } from '../ui'
import { EmptyState } from '../components/EmptyState'

const APP_VERSION = '1.0.1'

export function Profile() {
  const nav = useNavigate()
  const { user, signOut } = useAuth()
  const mine = useAsync(() => api<AgentAgency[]>('/api/agent-agencies'), []).data || []
  const logos = [...new Map(mine.map((m) => [m.agency.id, m.agency])).values()]
  return (
    <>
      <NavHeader title="Profile" />
      <button className="profile-card" onClick={() => nav('/profile/edit')}>
        <span className="avatar-btn">{user?.pictureUrl ? <img src={user.pictureUrl} alt="" referrerPolicy="no-referrer" /> : user?.avatarInitial}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 500 }}>{user?.fullName || user?.email}</div>
          <div className="meta" style={{ fontSize: 14, color: 'var(--text-2)', marginTop: 2 }}>{user?.mobile ? formatMobile(user.mobile) : user?.email}</div>
        </span>
        <Icon name="alt-arrow-right-linear" size={20} />
      </button>
      <div className="settings-group">
        <button className="settings-row" onClick={() => nav('/profile/agencies')}>
          <Icon name="shield-check-linear" size={22} /><span className="grow">Agencies</span>
          <span style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 13, color: 'var(--text-2)' }}>
            {logos.slice(0, 3).map((a) => <AgencyLogo key={a.id} agency={a} small />)}
            {logos.length > 3 && `+${logos.length - 3}`}
          </span>
          <Icon name="alt-arrow-right-linear" size={20} />
        </button>
        <button className="settings-row" onClick={() => nav('/profile/notifications')}>
          <Icon name="bell-linear" size={22} /><span className="grow">Notifications</span><Icon name="alt-arrow-right-linear" size={20} />
        </button>
        <button className="settings-row" onClick={() => nav('/profile/nudge-template')}>
          <Icon name="chat-round-dots-linear" size={22} /><span className="grow">Renewal message</span><Icon name="alt-arrow-right-linear" size={20} />
        </button>
      </div>
      <div className="settings-group">
        <button className="settings-row" onClick={() => nav('/reports')}>
          <Icon name="chart-2-linear" size={22} /><span className="grow">Reports</span><Icon name="alt-arrow-right-linear" size={20} />
        </button>
        <button className="settings-row" onClick={() => nav('/families')}>
          <Icon name="users-group-rounded-linear" size={22} /><span className="grow">Families</span><Icon name="alt-arrow-right-linear" size={20} />
        </button>
      </div>
      <div className="settings-group">
        <button className="settings-row" onClick={() => nav('/profile/support')}><Icon name="headphones-round-linear" size={22} /><span className="grow">Support</span><Icon name="alt-arrow-right-linear" size={20} /></button>
        <button className="settings-row" onClick={() => nav('/profile/feedback')}><Icon name="chat-square-like-linear" size={22} /><span className="grow">Feedback</span><Icon name="alt-arrow-right-linear" size={20} /></button>
        <button className="settings-row" onClick={() => nav('/profile/about')}><Icon name="info-circle-linear" size={22} /><span className="grow">About</span><Icon name="alt-arrow-right-linear" size={20} /></button>
      </div>
      <div className="profile-footer">
        <button className="btn btn-danger" onClick={() => { signOut(); nav('/welcome', { replace: true }) }}>Log Out</button>
        <span className="hint">Version {APP_VERSION}</span>
      </div>
    </>
  )
}

export function Agencies() {
  const nav = useNavigate()
  const { data, loading, reload } = useAsync(() => api<AgentAgency[]>('/api/agent-agencies'), [])
  const [menu, setMenu] = useState<AgentAgency | null>(null)
  const del = async (a: AgentAgency) => {
    if (!confirm(`Remove ${a.agency.shortName || a.agency.name} (${a.ownedByName})?`)) return
    await api(`/api/agent-agencies/${a.id}`, { method: 'DELETE' })
    setMenu(null)
    toast('Agency removed')
    reload()
  }
  return (
    <>
      <NavHeader title="Agencies" />
      {loading && !data ? <Spinner /> : data?.length === 0 ? (
        <EmptyState
          illustration="agencies"
          title="No agencies yet"
          action={{ label: 'Add an agency', onClick: () => nav('/profile/agencies/new') }}
        >
          Add the insurance companies whose policies you sell.
        </EmptyState>
      ) : (
        <div className="list">
          {data?.map((a) => (
            <div key={a.id} className="row dashed">
              <AgencyLogo agency={a.agency} />
              <span className="grow">
                <div className="title">{a.agency.shortName === 'National Insurance' ? a.agency.name : a.agency.shortName || a.agency.name}</div>
                <div className="meta"><Icon name="user-rounded-linear" size={14} /> {a.ownedByName}</div>
              </span>
              <button className="icon-circle" aria-label="More" onClick={() => setMenu(a)}><Icon name="menu-dots-linear" size={18} /></button>
            </div>
          ))}
        </div>
      )}
      <button className="fab no-nav" aria-label="Add agency" onClick={() => nav('/profile/agencies/new')}><Icon name="add-linear" size={28} /></button>
      {menu && (
        <Sheet title={menu.agency.shortName || menu.agency.name} onClose={() => setMenu(null)}>
          <button className="sheet-action" onClick={() => nav(`/profile/agencies/${menu.id}/edit`)}><Icon name="pen-linear" size={20} /> Edit</button>
          <button className="sheet-action danger" onClick={() => del(menu)}><Icon name="trash-bin-trash-linear" size={20} /> Remove</button>
        </Sheet>
      )}
    </>
  )
}

export function AddAgency() {
  const { id } = useParams()
  const nav = useNavigate()
  const catalog = useAsync(() => api<Agency[]>('/api/agencies'), [])
  const [agencyId, setAgencyId] = useState('')
  const [owner, setOwner] = useState('')
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!id) return
    api<AgentAgency[]>('/api/agent-agencies').then((l) => {
      const a = l.find((x) => String(x.id) === id)
      if (a) { setAgencyId(String(a.agency.id)); setOwner(a.ownedByName) }
    })
  }, [id])
  const save = async () => {
    if (!agencyId || !owner.trim() || (agencyId === 'new' && !newName.trim())) return toast('Both fields are required', true)
    setBusy(true)
    try {
      let aid = Number(agencyId)
      if (agencyId === 'new') aid = (await api<Agency>('/api/agencies', { body: { name: newName } })).id
      const body = { agencyId: aid, ownedByName: owner }
      if (id) await api(`/api/agent-agencies/${id}`, { method: 'PUT', body })
      else await api('/api/agent-agencies', { body })
      toast('Saved')
      nav('/profile/agencies', { replace: true })
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <NavHeader title={id ? 'Edit Agency' : 'Add Agencies'} />
      <div className="form">
        <div className="field">
          <label>Agency of<span className="req">*</span></label>
          <select className="input" required value={agencyId} onChange={(e) => setAgencyId(e.target.value)}>
            <option value="" disabled>Select Agency</option>
            {catalog.data?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            <option value="new">+ Add another insurance company…</option>
          </select>
        </div>
        {agencyId === 'new' && (
          <div className="field">
            <label>Insurance company name<span className="req">*</span></label>
            <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. SBI General Insurance" />
          </div>
        )}
        <div className="field">
          <label>Agency Owned by<span className="req">*</span></label>
          <input className="input" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Name" />
        </div>
      </div>
      <div className="bottom-cta"><button className="btn btn-primary" disabled={busy} onClick={save}>Save</button></div>
    </>
  )
}

export function NotificationSettings() {
  const { setSettings: setGlobal } = useAuth()
  const [s, setS] = useState<Settings | null>(null)
  const [days, setDays] = useState('30')
  const timer = useRef<number>()
  useEffect(() => {
    api<Settings>('/api/users/me/settings').then((x) => { setS(x); setDays(String(x.renewalLeadDays)) })
  }, [])
  const push = async (patch: Partial<Settings>) => {
    try {
      const x = await api<Settings>('/api/users/me/settings', { method: 'PUT', body: patch })
      setS(x)
      setGlobal(x)
      setDays(String(x.renewalLeadDays))
    } catch (e: any) {
      toast(e.message, true)
    }
  }
  const setLead = (n: number) => {
    const v = Math.max(1, Math.min(365, n || 1))
    setDays(String(v))
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => push({ renewalLeadDays: v }).then(() => toast(`Renewal alerts set to ${v} days before expiry`)), 600)
  }
  if (!s) return (<><NavHeader title="Notifications" /><Spinner /></>)
  const lead = Number(days) || s.renewalLeadDays
  return (
    <>
      <NavHeader title="Notifications" />
      <div className="px">
        <div className="setting-item">
          <div className="grow"><div className="t">Enable All</div><div className="d">Turn on all notifications.</div></div>
          <Toggle label="Enable all" on={s.enableAllNotifications} onChange={(v) => push({ enableAllNotifications: v })} />
        </div>
        <div className="setting-item">
          <div className="grow"><div className="t">Reminders</div><div className="d">Alerts for upcoming reminders</div></div>
          <Toggle label="Reminders" on={s.remindersEnabled} onChange={(v) => push({ remindersEnabled: v })} />
        </div>
        <div className="setting-item">
          <div className="grow"><div className="t">Renewals</div><div className="d">Alerts for upcoming renewals of {lead} {lead === 1 ? 'day' : 'days'}</div></div>
          <Toggle label="Renewals" on={s.renewalsEnabled} onChange={(v) => push({ renewalsEnabled: v })} />
        </div>
        <div className="setting-item" style={{ flexDirection: 'column', alignItems: 'stretch', opacity: s.renewalsEnabled ? 1 : 0.5 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div className="grow"><div className="t">Remind me before renewal</div><div className="d">Days before a policy’s expiry date</div></div>
            <div className="stepper">
              <button aria-label="Fewer days" onClick={() => setLead(lead - 1)}><Icon name="minus-linear" size={16} /></button>
              <input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} onBlur={() => setLead(Number(days))} aria-label="Reminder days" />
              <button aria-label="More days" onClick={() => setLead(lead + 1)}><Icon name="add-linear" size={16} /></button>
            </div>
          </div>
          <div className="pills" style={{ marginTop: 12 }}>
            {[7, 15, 30, 45, 60, 90].map((n) => (
              <button key={n} className={`pill${lead === n ? ' selected' : ''}`} style={{ height: 34, fontSize: 14 }} onClick={() => setLead(n)}>{n} days</button>
            ))}
          </div>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>Default is 30 days. This also sets the “Due in …” bucket on Home and Renewals.</p>
      </div>
    </>
  )
}

export function Support() {
  return (
    <>
      <NavHeader title="Support" />
      <div className="settings-group" style={{ marginTop: 8 }}>
        <a className="settings-row" href="mailto:support@yourdomain.com?subject=Insurewise%20support"><Icon name="letter-linear" size={22} /><span className="grow">Email support</span><Icon name="alt-arrow-right-linear" size={20} /></a>
      </div>
      <p className="hint px">support@yourdomain.com — replace with your support contact.</p>
    </>
  )
}

export function FeedbackPage() {
  const nav = useNavigate()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const faces = [
    { linear: 'confounded-circle-linear', bold: 'confounded-circle-bold', label: 'Very unhappy' },
    { linear: 'sad-circle-linear', bold: 'sad-circle-bold', label: 'Unhappy' },
    { linear: 'expressionless-circle-linear', bold: 'expressionless-circle-bold', label: 'Okay' },
    { linear: 'smile-circle-linear', bold: 'smile-circle-bold', label: 'Happy' },
    { linear: 'emoji-funny-circle-linear', bold: 'emoji-funny-circle-bold', label: 'Very happy' },
  ] as const
  const submit = async () => {
    setBusy(true)
    try {
      await api('/api/feedback', { body: { rating, comment } })
      toast('Thanks for your feedback!')
      nav(-1)
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <NavHeader title="Feedback" />
      <div className="form">
        <div className="field">
          <span className="label" style={{ fontSize: 16, color: 'var(--text)' }}>How happy are you with our app?</span>
          <div className="emoji-row">
            {faces.map((f, i) => (
              <button key={i} className={`emoji${rating === i + 1 ? ' on' : ''}`} aria-label={`${i + 1} of 5`} title={f.label} onClick={() => setRating(i + 1)}>
                <Icon name={rating === i + 1 ? f.bold : f.linear} size={30} />
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label" style={{ fontSize: 16, color: 'var(--text)' }}>Anything we can do better?</span>
          <textarea className="input" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tell us what you think" />
        </div>
      </div>
      <div className="bottom-cta"><button className="btn btn-primary" disabled={!rating || busy} onClick={submit}>Submit</button></div>
    </>
  )
}

export function About() {
  const nav = useNavigate()
  return (
    <>
      <NavHeader title="About" />
      <div className="settings-group" style={{ marginTop: 8 }}>
        <button className="settings-row" onClick={() => nav('/profile/about/terms')}><span className="grow">Terms & Conditions</span><Icon name="alt-arrow-right-linear" size={20} /></button>
        <button className="settings-row" onClick={() => nav('/profile/about/privacy')}><span className="grow">Privacy Policy</span><Icon name="alt-arrow-right-linear" size={20} /></button>
      </div>
      <div style={{ textAlign: 'center', marginTop: 24 }}>
        <img src="/assets/logo-insurewise.png" alt="Insurewise" style={{ height: 32 }} />
        <div className="hint" style={{ marginTop: 8 }}>Version {APP_VERSION}</div>
      </div>
    </>
  )
}

export function Legal({ kind }: { kind: 'terms' | 'privacy' }) {
  const text = kind === 'terms' ? TERMS : PRIVACY
  const headings = kind === 'terms' ? TERMS_HEADINGS : PRIVACY_HEADINGS
  return (
    <>
      <NavHeader title={kind === 'terms' ? 'Terms & Conditions' : 'Privacy Policy'} />
      <div className="legal">
        {text.split(/\n\n+/).map((para, i) => {
          const m = /^(\d+)\.\s+(.*)$/s.exec(para)
          if (m) {
            const h = headings.find((x) => m[2].startsWith(x + ' ')) || ''
            return (
              <div key={i}>
                <h4>{m[1]}. {h}</h4>
                <p>{h ? m[2].slice(h.length + 1) : m[2]}</p>
              </div>
            )
          }
          return <p key={i} style={i === 0 ? { color: 'var(--text-2)', fontSize: 14 } : undefined}>{para}</p>
        })}
      </div>
    </>
  )
}
