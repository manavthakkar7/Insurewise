/** In-memory handoff so a File can move from the Add Policy picker to /scan.
 *  Kept until extract finishes so React Strict Mode remounts don't lose the file. */

import type { ScanResult } from './types'

export type ScanHandoff = {
  file: File
  clientId?: number
  policyId?: number
  /** Precomputed extract, so a bulk review does not call the reader again. */
  result?: ScanResult
  /** After save (or back), go here instead of the client page. */
  returnTo?: string
  /** Bulk list item to mark saved after a successful review. */
  bulkId?: string
}

let pending: ScanHandoff | null = null

export function setScanHandoff(handoff: ScanHandoff) {
  pending = handoff
}

export function peekScanHandoff(): ScanHandoff | null {
  return pending
}

export function clearScanHandoff() {
  pending = null
}
