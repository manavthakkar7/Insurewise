import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { setScanHandoff } from '../scanHandoff'
import { Sheet } from '../ui'

/** Figma node 564:2034 — "How do you want to add the policy?" */
export function AddPolicySheet({
  onClose,
  clientId,
  policyId,
  later,
}: {
  onClose: () => void
  clientId?: number
  /** When set, the scan or manual form updates this existing (usually empty next-year) policy. */
  policyId?: number
  later?: { label: string; onClick: () => void }
}) {
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)

  const openPicker = () => {
    fileRef.current?.click()
  }

  const onPicked = (file?: File) => {
    if (!file) return
    setScanHandoff({ file, clientId, policyId })
    onClose()
    nav('/scan')
  }

  const typeItIn = () => {
    onClose()
    nav(policyId ? `/policies/${policyId}/edit` : clientId ? `/clients/${clientId}/policies/new` : '/clients/new')
  }

  return (
    <Sheet onClose={onClose} className="add-choice-sheet">
      <div className="add-choice" data-testid="add-policy-sheet">
        <h3 className="add-choice-title" id="add-choice-title">How do you want to add the policy?</h3>
        <div className="add-choice-options">
          <button type="button" className="add-choice-option" data-testid="add-policy-scan" onClick={openPicker}>
            <Icon name="scanner-linear" size={24} />
            <span className="add-choice-copy">
              <b>Scan policy copy</b>
              <span>Upload PDF and we auto-fill the details</span>
            </span>
          </button>
          <button type="button" className="add-choice-option" data-testid="add-policy-manual" onClick={typeItIn}>
            <Icon name="pen-linear" size={24} />
            <span className="add-choice-copy">
              <b>Enter details manually</b>
              <span>Enter the policy details yourself.</span>
            </span>
          </button>
        </div>
        {later && (
          <button type="button" className="add-choice-later" data-testid="add-policy-later" onClick={() => { later.onClick(); onClose() }}>
            {later.label}
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        hidden
        accept="image/*,application/pdf"
        onChange={(e) => { onPicked(e.target.files?.[0]); e.target.value = '' }}
      />
    </Sheet>
  )
}
