import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { NavHeader, Spinner, toast } from '../ui'

const LABELS: Record<string, string> = {
  clientFirstName: 'First name', clientName: 'Full name', product: 'Policy name', policyType: 'Category', insurer: 'Insurer',
  policyNumber: 'Policy no.', premium: 'Premium', sumInsured: 'Sum insured', dueDate: 'Due date', daysLeft: 'Days left',
  agentName: 'Your name', agentPhone: 'Your phone',
}

type Tpl = { template: string; defaultTemplate: string; placeholders: string[]; providerEnabled: boolean }

export default function NudgeTemplate() {
  const [tpl, setTpl] = useState<Tpl | null>(null)
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<{ message: string; sampleClient: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { api<Tpl>('/api/nudge-template').then((t) => { setTpl(t); setText(t.template) }) }, [])
  useEffect(() => {
    if (!tpl) return
    const t = setTimeout(() => api('/api/nudge-template/preview', { body: { template: text } }).then(setPreview).catch(() => {}), 250)
    return () => clearTimeout(t)
  }, [text, tpl])

  const insert = (key: string) => {
    const el = ref.current
    const token = `{${key}}`
    if (!el) return setText(text + token)
    const s = el.selectionStart ?? text.length, e = el.selectionEnd ?? text.length
    const next = text.slice(0, s) + token + text.slice(e)
    setText(next)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + token.length, s + token.length) })
  }
  const save = async () => {
    setBusy(true)
    try {
      const t = await api<Tpl>('/api/nudge-template', { method: 'PUT', body: { template: text } })
      setTpl(t); setText(t.template)
      toast('Template saved')
    } catch (e: any) { toast(e.message, true) } finally { setBusy(false) }
  }

  if (!tpl) return (<><NavHeader title="Renewal Message" /><Spinner /></>)
  return (
    <>
      <NavHeader title="Renewal Message" />
      <div className="form">
        <div className="hint">This message is prefilled when you tap WhatsApp or SMS on a renewal. Tap a chip to insert a detail. Text inside <code>[[ ]]</code> is left out when a detail inside it is missing.</div>
        <div className="field">
          <label>Template</label>
          <textarea ref={ref} className="input nudge-text" rows={7} value={text} onChange={(e) => setText(e.target.value)} aria-label="Template" />
        </div>
        <div className="placeholder-chips">
          {tpl.placeholders.map((p) => <button key={p} type="button" className="chip" onClick={() => insert(p)}>{LABELS[p] || p}</button>)}
        </div>
        <div className="field">
          <label>Preview{preview?.sampleClient ? ` for ${preview.sampleClient}` : ''}</label>
          <div className="wa-bubble">{preview?.message || '…'}</div>
        </div>
        {text !== tpl.defaultTemplate && <button type="button" className="btn btn-secondary" onClick={() => setText(tpl.defaultTemplate)}>Reset to default</button>}
        {!tpl.providerEnabled && <div className="hint">Automatic sending (Twilio WhatsApp) is off. Messages open in your own WhatsApp or SMS app, so clients see your number.</div>}
      </div>
      <div className="bottom-cta"><button className="btn btn-primary" disabled={busy || text === tpl.template} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></div>
    </>
  )
}
