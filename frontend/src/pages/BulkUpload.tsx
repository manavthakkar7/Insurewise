import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { getBulkItems, subscribeBulk, updateBulkItem, type BulkItem, type BulkStatus } from '../bulkUpload'
import { Icon } from '../icons/Icon'
import { setScanHandoff } from '../scanHandoff'
import type { ScanResult } from '../types'
import { NavHeader, Spinner } from '../ui'

const STATUS_TEXT: Record<BulkStatus, string> = {
  waiting: 'Waiting',
  reading: 'Reading…',
  ready: 'Ready to review',
  failed: "Couldn't read",
  saved: 'Saved',
}

export default function BulkUpload() {
  const nav = useNavigate()
  const [, setTick] = useState(0)
  const items = getBulkItems()

  useEffect(() => subscribeBulk(() => setTick((n) => n + 1)), [])

  useEffect(() => {
    let cancelled = false
    let pumping = false
    let ac: AbortController | undefined
    const resetReading = () => {
      getBulkItems()
        .filter((it) => it.status === 'reading')
        .forEach((it) => updateBulkItem(it.id, { status: 'waiting', error: undefined }))
    }
    const pump = async () => {
      if (pumping) return
      pumping = true
      try {
        while (!cancelled) {
          const next = getBulkItems().find((it) => it.status === 'waiting')
          if (!next) break
          updateBulkItem(next.id, { status: 'reading', error: undefined })
          try {
            const fd = new FormData()
            fd.append('file', next.file)
            const controller = new AbortController()
            ac = controller
            const timer = window.setTimeout(() => controller.abort(), 60_000)
            let r: ScanResult
            try {
              r = await api<ScanResult>('/api/ocr/extract', { form: fd, signal: controller.signal })
            } finally {
              window.clearTimeout(timer)
            }
            if (cancelled) return
            updateBulkItem(next.id, { status: 'ready', result: r, error: undefined })
          } catch (e: any) {
            if (cancelled) return
            const aborted = e?.name === 'AbortError'
            updateBulkItem(next.id, {
              status: 'failed',
              error: aborted
                ? 'Reading this file took too long.'
                : (e?.message || "We couldn't read this file."),
            })
          }
        }
      } finally {
        pumping = false
      }
    }
    const unsub = subscribeBulk(() => {
      if (!pumping && getBulkItems().some((it) => it.status === 'waiting')) void pump()
    })
    void pump()
    return () => {
      cancelled = true
      ac?.abort()
      resetReading()
      unsub()
    }
  }, [])

  const review = (it: BulkItem) => {
    if (it.status !== 'ready' || !it.result) return
    setScanHandoff({ file: it.file, result: it.result, returnTo: '/scan/bulk', bulkId: it.id })
    nav('/scan')
  }

  const retry = (it: BulkItem) => {
    updateBulkItem(it.id, { status: 'waiting', error: undefined, result: undefined })
  }

  if (items.length === 0) {
    return (
      <>
        <NavHeader title="Bulk upload" onBack={() => nav('/')} />
        <div className="form" style={{ padding: '24px 16px' }}>
          <p className="bulk-summary">No files in this batch. Go back to Home and choose Bulk file upload.</p>
        </div>
      </>
    )
  }

  const reading = items.filter((it) => it.status === 'reading').length
  const ready = items.filter((it) => it.status === 'ready').length
  const failed = items.filter((it) => it.status === 'failed').length
  const saved = items.filter((it) => it.status === 'saved').length
  const waiting = items.filter((it) => it.status === 'waiting').length
  const current = items.find((it) => it.status === 'reading')
  const done = waiting === 0 && reading === 0
  const parts: string[] = [`${items.length} file${items.length === 1 ? '' : 's'}`]
  if (!done && current) parts.push(`reading ${items.indexOf(current) + 1} of ${items.length}`)
  if (ready) parts.push(`${ready} ready`)
  if (saved) parts.push(`${saved} saved`)
  if (failed) parts.push(`${failed} couldn't be read`)

  return (
    <>
      <NavHeader
        title="Bulk upload"
        onBack={() => nav('/')}
        right={saved > 0 || done ? <button type="button" className="link-btn" onClick={() => nav('/')}>Done</button> : undefined}
      />
      <p className="bulk-summary" data-testid="bulk-summary">{parts.join(' · ')}</p>
      <div className="list bulk-list" data-testid="bulk-list">
        {items.map((it) => {
          const isImage = it.file.type.startsWith('image/')
          const name = it.result?.fields?.fullName?.value
          const meta = it.status === 'ready' && name
            ? String(name)
            : it.status === 'failed' && it.error
              ? it.error
              : STATUS_TEXT[it.status]
          return (
            <div key={it.id} className={`row no-avatar bulk-row bulk-${it.status}`} data-testid={`bulk-item-${it.status}`}>
              <span className={`file-ic${isImage ? ' img' : ''}`}>
                {it.status === 'reading' ? <Spinner />
                  : it.status === 'saved' ? <Icon name="check-circle-linear" size={20} />
                    : it.status === 'failed' ? <Icon name="danger-triangle-linear" size={20} />
                      : <Icon name={isImage ? 'gallery-linear' : 'document-text-linear'} size={20} />}
              </span>
              <span className="grow">
                <span className="title">{it.file.name}</span>
                <span className="meta">{meta}</span>
              </span>
              {it.status === 'ready' && (
                <button type="button" className="bulk-action" onClick={() => review(it)}>Review</button>
              )}
              {it.status === 'failed' && (
                <button type="button" className="bulk-action" onClick={() => retry(it)}>Try again</button>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

