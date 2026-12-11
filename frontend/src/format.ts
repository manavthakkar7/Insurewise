import type { PolicyType, Reminder } from './types'

export const POLICY_TYPES: { value: PolicyType; label: string; short: string }[] = [
  { value: 'FIRE', label: 'Fire', short: 'Fire' },
  { value: 'HOME', label: 'Home', short: 'Home' },
  { value: 'HEALTH', label: 'Health', short: 'Health' },
  { value: 'HEALTH_TOP_UP', label: 'Health Top-up', short: 'Top Up' },
  { value: 'MOTOR', label: 'Motor', short: 'Motor' },
  { value: 'TRAVEL', label: 'Travel', short: 'Travel' },
  { value: 'WAREHOUSE', label: 'Warehouse', short: 'Warehouse' },
  { value: 'PA', label: 'P.A.', short: 'P.A.' },
  { value: 'LIFE', label: 'Life', short: 'Life' },
]

/** URL slug for a policy type, e.g. HEALTH_TOP_UP -> "health-top-up" (used in /clients?type=…). */
export const typeSlug = (t: PolicyType) => t.toLowerCase().replace(/_/g, '-')
/** Parses ?type=health,motor (case-insensitive, '-' or '_') into known policy types, ignoring unknown ones. */
export function typesFromParam(raw: string | null): PolicyType[] {
  if (!raw) return []
  const out: PolicyType[] = []
  for (const part of raw.split(',')) {
    const v = part.trim().toUpperCase().replace(/[-\s]/g, '_') as PolicyType
    if (POLICY_TYPES.some((p) => p.value === v) && !out.includes(v)) out.push(v)
  }
  return out
}

export const typeLabel = (t: PolicyType) => POLICY_TYPES.find((p) => p.value === t)?.label ?? t

const pad = (n: number) => String(n).padStart(2, '0')

export function parseDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** dd/mm/yy */
export function dmy(iso?: string | null) {
  if (!iso) return '—'
  const d = parseDate(iso)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`
}

/** dd/mm/yyyy */
export function dmyyyy(iso?: string | null) {
  if (!iso) return '—'
  const d = parseDate(iso)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function daysLeftLabel(days: number | null, status?: string) {
  if (status === 'RENEWED') return 'Renewed'
  if (days === null) return ''
  if (status === 'LAPSED') return 'Lapsed'
  if (days < 0) return `Expired ${-days}d ago`
  if (days === 0) return 'Due today'
  return `${days}d left`
}

export function formatMobile(m?: string | null) {
  if (!m) return ''
  const digits = m.replace(/\D/g, '')
  if (digits.length === 10) return `${digits.slice(0, 5)} ${digits.slice(5)}`
  return m
}

export function time12(t?: string | null) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${pad(m)} ${ap}`
}

export function reminderWhen(r: Reminder) {
  const d = parseDate(r.date)
  const today = parseDate(todayIso())
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000)
  const day = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : dmy(r.date)
  const rep = r.remindWhen === 'DAILY' ? ' • Daily' : r.remindWhen === 'WEEKLY' ? ' • Weekly' : r.remindWhen === 'MONTHLY' ? ' • Monthly' : ''
  return `${day}, ${r.allDay || !r.time ? 'Full day' : time12(r.time)}${rep}`
}

export function relativeTime(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** ₹12,34,567 (Indian grouping) */
export function inr(v?: number | string | null, dash = '—') {
  if (v === null || v === undefined || v === '') return dash
  return '₹' + Math.round(Number(v)).toLocaleString('en-IN')
}

/** ₹1.2L / ₹3.4Cr / ₹45.6K for tight spaces */
export function inrShort(v?: number | null) {
  const n = Number(v || 0)
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(n >= 1e8 ? 0 : 1)}Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1)}L`
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(0)}K`
  return `₹${Math.round(n)}`
}

export const RELATIONS: { value: import('./types').Relation; label: string }[] = [
  { value: 'HEAD', label: 'Head' },
  { value: 'SPOUSE', label: 'Spouse' },
  { value: 'CHILD', label: 'Child' },
  { value: 'PARENT', label: 'Parent' },
  { value: 'SIBLING', label: 'Sibling' },
  { value: 'GRANDPARENT', label: 'Grandparent' },
  { value: 'IN_LAW', label: 'In-law' },
  { value: 'OTHER', label: 'Other' },
]
export const relationLabel = (r?: string | null) => RELATIONS.find((x) => x.value === r)?.label ?? ''

/** Maps a relation word printed on a policy ("Son", "Wife", "Self") to a family relation. */
export function relationFromText(t?: string | null): import('./types').Relation {
  const s = (t || '').toLowerCase()
  if (/self|proposer|insured/.test(s)) return 'HEAD'
  if (/spouse|wife|husband/.test(s)) return 'SPOUSE'
  if (/son|daughter|child|kid/.test(s)) return 'CHILD'
  if (/in-law|in law/.test(s)) return 'IN_LAW'
  if (/father|mother|parent/.test(s)) return 'PARENT'
  if (/brother|sister|sibling/.test(s)) return 'SIBLING'
  return 'OTHER'
}

/** "Nudged 2d ago" style label for an ISO instant */
export function agoShort(iso?: string | null) {
  if (!iso) return ''
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 30) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export function dateTimeLabel(iso: string) {
  return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' })
}

export function surname(name: string) {
  const p = name.trim().split(/\s+/)
  return p[p.length - 1]
}
