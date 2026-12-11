import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import type { NudgeInfo, Policy } from '../types'
import { Sheet, Spinner, WhatsAppIcon, toast } from '../ui'

/** Builds the deep links from the filled template message. */
export function nudgeLinks(phone: string | null, message: string) {
  if (!phone) return { wa: null, sms: null }
  const digits = phone.replace(/\D/g, '')
  const enc = encodeURIComponent(message)
  return { wa: `https://wa.me/${digits}?text=${enc}`, sms: `sms:+${digits}?body=${enc}` }
}

/**
 * Send Renewal Message sheet (Figma 570:2110).
 * Message is filled from the agent's template and is read-only here;
 * Edit Template opens the Profile renewal-message screen.
 * The WhatsApp / SMS link opens synchronously in the click handler
 * (so mobile browsers don't block it); the log call is fire-and-forget.
 */
export function NudgeSheet({ policy, onClose, onSent }: { policy: Policy; onClose: () => void; onSent?: (channel: string) => void }) {
  const nav = useNavigate()
  const [info, setInfo] = useState<NudgeInfo | null>(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    api<NudgeInfo>(`/api/policies/${policy.id}/nudge`).then((i) => { setInfo(i); setMsg(i.message) }).catch((e) => setErr(e.message))
  }, [policy.id])

  const links = nudgeLinks(info?.phone ?? null, msg)

  const send = (channel: 'WHATSAPP' | 'SMS') => {
    const url = channel === 'WHATSAPP' ? links.wa : links.sms
    if (!url) return toast('No mobile number saved for this client', true)
    if (channel === 'WHATSAPP') window.open(url, '_blank', 'noopener')
    else window.location.href = url
    api(`/api/policies/${policy.id}/nudges`, { body: { channel, message: msg } })
      .then(() => { toast(`Logged ${channel === 'SMS' ? 'SMS' : 'WhatsApp'} nudge`); onSent?.(channel) })
      .catch((e) => toast(e.message, true))
    onClose()
  }

  const editTemplate = () => {
    onClose()
    nav('/profile/nudge-template')
  }

  return (
    <Sheet onClose={onClose} className="send-renewal-sheet">
      <div className="send-renewal" data-testid="send-renewal-sheet">
        <h3 className="send-renewal-title" id="send-renewal-title">Send Renewal Message</h3>
        {err && <div className="notice danger">{err}</div>}
        {!info && !err && <Spinner />}
        {info && (
          <>
            <div className="send-renewal-message" aria-label="Message">{msg}</div>
            <button type="button" className="send-renewal-edit" onClick={editTemplate}>Edit Template</button>
            {!info.phone && <div className="notice danger">No mobile number saved. Add one to the client to send this message.</div>}
            <div className="send-renewal-actions">
              <button
                type="button"
                className="send-renewal-btn send-renewal-btn-sms"
                disabled={!info.phone || !msg.trim()}
                onClick={() => send('SMS')}
              >
                <Icon name="chat-round-line-linear" size={24} /> SMS
              </button>
              <button
                type="button"
                className="send-renewal-btn send-renewal-btn-wa"
                disabled={!info.phone || !msg.trim()}
                onClick={() => send('WHATSAPP')}
              >
                <WhatsAppIcon size={24} variant="outline" /> WhatsApp
              </button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
