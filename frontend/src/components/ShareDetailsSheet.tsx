import { useState } from 'react'
import { getToken } from '../api'
import { dmyyyy, inr, typeLabel } from '../format'
import type { Policy } from '../types'
import { Sheet, Toggle, toast } from '../ui'

export function policyShareText(p: Policy) {
  const lines = [
    `Client: ${p.clientName}`,
    `Policy: ${p.productName || typeLabel(p.policyType)}`,
    `Insurer: ${p.agency.shortName || p.agency.name}`,
    `Policy number: ${p.policyNumber || '—'}`,
    `Sum insured: ${inr(p.sumInsured)}`,
    `Premium: ${inr(p.premium)}`,
    `Renewal date: ${dmyyyy(p.expiryDate)}`,
  ]
  return lines.join('\n')
}

async function fetchPolicyFile(p: Policy): Promise<File | null> {
  if (!p.hasDocument) return null
  const res = await fetch(`/api/policies/${p.id}/document`, { headers: { Authorization: `Bearer ${getToken()}` } })
  if (!res.ok) return null
  const blob = await res.blob()
  const name = p.documentName || 'policy.pdf'
  return new File([blob], name, { type: blob.type || 'application/pdf' })
}

export function ShareDetailsSheet({ policy, onClose }: { policy: Policy; onClose: () => void }) {
  const [attach, setAttach] = useState(false)
  const [busy, setBusy] = useState(false)
  const text = policyShareText(policy)

  const share = async () => {
    setBusy(true)
    try {
      const file = attach ? await fetchPolicyFile(policy) : null
      const canFiles = !!(file && navigator.canShare && navigator.canShare({ files: [file] }))
      if (navigator.share) {
        const data: ShareData = { title: `Policy details — ${policy.clientName}`, text }
        if (canFiles && file) data.files = [file]
        try {
          await navigator.share(data)
          onClose()
          return
        } catch (e: any) {
          if (e?.name === 'AbortError') { onClose(); return }
        }
      }
      await navigator.clipboard.writeText(text)
      toast('Details copied to clipboard')
      onClose()
    } catch (e: any) {
      try {
        await navigator.clipboard.writeText(text)
        toast('Details copied to clipboard')
        onClose()
      } catch {
        toast(e?.message || 'Could not share', true)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="Share Details" onClose={onClose} className="share-details-sheet">
      <div className="share-details" data-testid="share-details-sheet">
        <pre className="share-details-text">{text}</pre>
        {policy.hasDocument && (
          <label className="share-attach">
            <span>Attach policy PDF</span>
            <Toggle on={attach} onChange={setAttach} label="Attach policy PDF" />
          </label>
        )}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={share} data-testid="share-details-go">
          {busy ? 'Sharing…' : 'Share'}
        </button>
      </div>
    </Sheet>
  )
}
