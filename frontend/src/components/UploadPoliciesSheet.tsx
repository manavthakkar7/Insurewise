import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../icons/Icon'
import { setBulkFiles, BULK_MAX } from '../bulkUpload'
import { setScanHandoff } from '../scanHandoff'
import { Sheet, toast } from '../ui'

/** Same structure and styling as the Add Policy sheet (Figma 564:2034). */
export function UploadPoliciesSheet({ onClose }: { onClose: () => void }) {
  const nav = useNavigate()
  const singleRef = useRef<HTMLInputElement>(null)
  const bulkRef = useRef<HTMLInputElement>(null)

  const onSingle = (file?: File) => {
    if (!file) return
    setScanHandoff({ file })
    onClose()
    nav('/scan')
  }

  const onBulk = (list?: FileList | null) => {
    if (!list || list.length === 0) return
    const files = Array.from(list)
    const { taken, skipped } = setBulkFiles(files)
    if (taken === 0) return
    if (skipped > 0) {
      toast(`You can upload up to ${BULK_MAX} files at a time. We'll start with the first ${BULK_MAX}.`)
    }
    onClose()
    nav('/scan/bulk')
  }

  return (
    <Sheet onClose={onClose} className="add-choice-sheet">
      <div className="add-choice" data-testid="upload-policies-sheet">
        <h3 className="add-choice-title" id="upload-choice-title">How do you want to upload?</h3>
        <div className="add-choice-options">
          <button type="button" className="add-choice-option" data-testid="upload-single" onClick={() => singleRef.current?.click()}>
            <Icon name="document-text-linear" size={24} />
            <span className="add-choice-copy">
              <b>Single file upload</b>
              <span>Upload one policy PDF or photo and we auto-fill the details</span>
            </span>
          </button>
          <button type="button" className="add-choice-option" data-testid="upload-bulk" onClick={() => bulkRef.current?.click()}>
            <Icon name="documents-linear" size={24} />
            <span className="add-choice-copy">
              <b>Bulk file upload</b>
              <span>Upload many policies at once and review them one by one</span>
            </span>
          </button>
        </div>
      </div>
      <input
        ref={singleRef}
        type="file"
        hidden
        accept="image/*,application/pdf"
        onChange={(e) => { onSingle(e.target.files?.[0]); e.target.value = '' }}
      />
      <input
        ref={bulkRef}
        type="file"
        hidden
        multiple
        accept="image/*,application/pdf"
        onChange={(e) => { onBulk(e.target.files); e.target.value = '' }}
      />
    </Sheet>
  )
}
