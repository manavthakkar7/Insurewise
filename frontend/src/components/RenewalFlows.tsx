import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { dmyyyy, typeLabel } from '../format'
import type { Policy } from '../types'
import { toast } from '../ui'
import { AddPolicySheet } from './AddPolicySheet'
import { ConfirmDialog } from './ConfirmDialog'
import { MoreActionsSheet } from './MoreActionsSheet'
import { NudgeSheet } from './Nudge'
import { ShareDetailsSheet } from './ShareDetailsSheet'

export type RenewResult = { previous: Policy; next: Policy }

export function reminderTitleFor(p: Policy) {
  return `Renewal: ${p.clientName} – ${p.productName || typeLabel(p.policyType)} (due ${dmyyyy(p.expiryDate)})`
}

export function useRenewalFlows(onChanged: () => void) {
  const nav = useNavigate()
  const [more, setMore] = useState<Policy | null>(null)
  const [renewed, setRenewed] = useState<RenewResult | null>(null)
  const [nudge, setNudge] = useState<Policy | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Policy | null>(null)
  const [share, setShare] = useState<Policy | null>(null)
  const [busy, setBusy] = useState(false)

  const markRenewed = async (p: Policy) => {
    if (busy) return
    setBusy(true)
    try {
      const r = await api<RenewResult>(`/api/policies/${p.id}/renew`, { method: 'POST', body: {} })
      setRenewed(r)
      onChanged()
    } catch (e: any) {
      toast(e.message || 'Could not mark as renewed', true)
    } finally {
      setBusy(false)
    }
  }

  const viewDetails = (p: Policy) => {
    nav(`/clients/${p.clientId}?policyId=${p.id}&renewal=1`)
  }

  const setReminder = (p: Policy) => {
    nav(`/reminders/new?title=${encodeURIComponent(reminderTitleFor(p))}&clientId=${p.clientId}&policyId=${p.id}`)
  }

  const lapse = async (p: Policy) => {
    try {
      await api(`/api/policies/${p.id}/lapse`, { method: 'POST', body: {} })
      toast('Renewal removed. The policy is marked Lapsed.')
      setConfirmDelete(null)
      onChanged()
    } catch (e: any) {
      toast(e.message || 'Could not remove this renewal', true)
    }
  }

  const ui = (
    <>
      {more && (
        <MoreActionsSheet
          onClose={() => setMore(null)}
          onView={() => viewDetails(more)}
          onReminder={() => setReminder(more)}
          onShare={() => setShare(more)}
          onDelete={() => setConfirmDelete(more)}
        />
      )}
      {renewed && (
        <AddPolicySheet
          clientId={renewed.next.clientId}
          policyId={renewed.next.id}
          onClose={() => setRenewed(null)}
          later={{ label: 'I will do it later', onClick: () => setRenewed(null) }}
        />
      )}
      {confirmDelete && (
        <ConfirmDialog
          title="Remove this renewal?"
          body="The client stays; the policy is marked Lapsed."
          confirmLabel="Remove"
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => lapse(confirmDelete)}
        />
      )}
      {share && <ShareDetailsSheet policy={share} onClose={() => setShare(null)} />}
      {nudge && <NudgeSheet policy={nudge} onClose={() => setNudge(null)} onSent={() => { setNudge(null); onChanged() }} />}
    </>
  )

  return {
    markRenewed,
    viewDetails,
    setReminder,
    openMore: setMore,
    openShare: setShare,
    openDelete: setConfirmDelete,
    openNudge: setNudge,
    ui,
  }
}
