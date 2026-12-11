import type { ScanResult } from './types'

/** Max files in one bulk upload, to stay well within the Gemini free-tier rate limit. */
export const BULK_MAX = 10

export type BulkStatus = 'waiting' | 'reading' | 'ready' | 'failed' | 'saved'

export type BulkItem = {
  id: string
  file: File
  status: BulkStatus
  error?: string
  result?: ScanResult
}

let items: BulkItem[] = []
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((fn) => fn())
}

export function getBulkItems(): BulkItem[] {
  return items
}

export function subscribeBulk(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function setBulkFiles(files: File[]): { taken: number; skipped: number } {
  const takenFiles = files.slice(0, BULK_MAX)
  const skipped = Math.max(0, files.length - BULK_MAX)
  const stamp = Date.now()
  items = takenFiles.map((file, i) => ({
    id: `${stamp}-${i}-${file.name}`,
    file,
    status: 'waiting',
  }))
  emit()
  return { taken: takenFiles.length, skipped }
}

export function updateBulkItem(id: string, patch: Partial<Omit<BulkItem, 'id' | 'file'>>) {
  items = items.map((it) => (it.id === id ? { ...it, ...patch } : it))
  emit()
}

export function markBulkSaved(id: string) {
  updateBulkItem(id, { status: 'saved' })
}

export function clearBulk() {
  items = []
  emit()
}
