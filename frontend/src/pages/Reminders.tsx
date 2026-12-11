import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import { reminderWhen, todayIso } from '../format'
import type { Client, Reminder } from '../types'
import { Check, NavHeader, Spinner, toast, useAsync } from '../ui'
import { EmptyState } from '../components/EmptyState'

export function Reminders() {
  const nav = useNavigate()
  const { data, loading, reload, setData } = useAsync(() => api<Reminder[]>('/api/reminders'), [])
  const toggle = async (r: Reminder) => {
    const updated = await api<Reminder>(`/api/reminders/${r.id}`, { method: 'PUT', body: { ...r, done: !r.done } })
    setData((data || []).map((x) => (x.id === r.id ? updated : x)))
  }
  const del = async (r: Reminder) => {
    await api(`/api/reminders/${r.id}`, { method: 'DELETE' })
    toast('Reminder deleted')
    reload()
  }
  const open = (data || []).filter((r) => !r.done)
  const done = (data || []).filter((r) => r.done)
  const row = (r: Reminder) => (
    <div key={r.id} className="row" role="button" tabIndex={0} onClick={() => nav(`/reminders/${r.id}/edit`)}>
      <button aria-label="Mark done" onClick={(e) => { e.stopPropagation(); toggle(r) }} style={{ width: 40, display: 'grid', placeItems: 'center' }}>
        <Check on={r.done} />
      </button>
      <span className="grow">
        <div className="title" style={r.done ? { textDecoration: 'line-through', color: 'var(--text-3)' } : undefined}>{r.title}</div>
        <div className="meta"><Icon name="calendar-linear" size={14} /> {reminderWhen(r)}</div>
      </span>
      <button className="icon-circle" aria-label="Delete" onClick={(e) => { e.stopPropagation(); del(r) }}><Icon name="trash-bin-trash-linear" size={16} /></button>
    </div>
  )
  return (
    <>
      <NavHeader title="Reminders" />
      {loading && !data ? <Spinner /> : data?.length === 0 ? (
        <EmptyState
          illustration="reminders"
          title="No reminders yet"
          action={{ label: 'Add a reminder', onClick: () => nav('/reminders/new') }}
        >
          Add a reminder for a follow-up, a renewal call, or anything else you don’t want to miss.
        </EmptyState>
      ) : (
        <div className="list">
          {open.map(row)}
          {done.length > 0 && <div className="group-header" style={{ top: 72 }}><span>Completed</span><span>{done.length}</span></div>}
          {done.map(row)}
        </div>
      )}
      <button className="fab no-nav" aria-label="Add reminder" onClick={() => nav('/reminders/new')}><Icon name="add-linear" size={28} /></button>
    </>
  )
}

const WHEN = [
  { v: 'ONCE', l: 'None' },
  { v: 'DAILY', l: 'Daily' },
  { v: 'WEEKLY', l: 'Weekly' },
  { v: 'MONTHLY', l: 'Monthly' },
]

export function AddReminder() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const clients = useAsync(() => api<Client[]>('/api/clients?sort=CLIENT_NAME_ASC'), []).data || []
  const [title, setTitle] = useState(params.get('title') || '')
  const [when, setWhen] = useState('ONCE')
  const [date, setDate] = useState(todayIso())
  const [time, setTime] = useState('10:00')
  const [allDay, setAllDay] = useState(false)
  const [clientId, setClientId] = useState(params.get('clientId') || '')
  const [policyId, setPolicyId] = useState(params.get('policyId') || '')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(params.get('note') || '')
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!id) return
    api<Reminder[]>('/api/reminders').then((list) => {
      const r = list.find((x) => String(x.id) === id)
      if (!r) return
      setTitle(r.title); setWhen(r.remindWhen || 'ONCE'); setDate(r.date); setTime(r.time?.slice(0, 5) || '10:00')
      setAllDay(r.allDay); setClientId(r.clientId ? String(r.clientId) : ''); setPolicyId(r.policyId ? String(r.policyId) : ''); setNote(r.note || '')
    })
  }, [id])

  const save = async () => {
    setTried(true)
    if (!title.trim() || !date) return
    setBusy(true)
    const body = { title, remindWhen: when, date, time: allDay ? null : time, allDay, note: note.trim() || null, clientId: clientId ? Number(clientId) : null, policyId: policyId ? Number(policyId) : null }
    try {
      if (id) await api(`/api/reminders/${id}`, { method: 'PUT', body })
      else await api('/api/reminders', { body })
      toast(id ? 'Reminder updated' : 'Reminder added')
      nav('/reminders', { replace: true })
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <NavHeader title={id ? 'Edit Reminder' : 'Add Reminder'} />
      <div className="form">
        <div className="field">
          <label>Reminder Title<span className="req">*</span></label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Call Narendra for renewal" />
          {tried && !title.trim() && <span className="error-text">The input is invalid.</span>}
        </div>
        <div className="field">
          <span className="label">Repeat</span>
          <div className="pills">
            {WHEN.map((w) => <button type="button" key={w.v} className={`pill${when === w.v ? ' selected' : ''}`} onClick={() => setWhen(w.v)}>{w.l}</button>)}
          </div>
        </div>
        <div className="field">
          <label>Calendar<span className="req">*</span></label>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field">
          <label style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Time{!allDay && <span className="req">*</span>}</span>
            <button type="button" className="link-btn" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={() => setAllDay(!allDay)}>
              <Check on={allDay} /> Full day
            </button>
          </label>
          <input className="input" type="time" value={time} disabled={allDay} onChange={(e) => setTime(e.target.value)} style={allDay ? { opacity: 0.5 } : undefined} />
        </div>
        <div className="field">
          <label>Note</label>
          <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" />
        </div>
        <div className="field">
          <label>Client (optional)</label>
          <select className="input" value={clientId} onChange={(e) => { setClientId(e.target.value); setPolicyId('') }}>
            <option value="">None</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
          </select>
        </div>
        <p className="hint">You’ll get an in-app notification when it’s due (if Reminders notifications are on).</p>
      </div>
      <div className="bottom-cta">
        <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </>
  )
}
