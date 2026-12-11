import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Icon, type SolarIconName } from './icons/Icon'
import { api } from './api'
import { useAuth } from './auth'
import type { Agency, PolicyType } from './types'

/** Solar icon per insurance category (linear = default, bold = selected). */
export const POLICY_ICONS: Record<PolicyType, { linear: SolarIconName; bold: SolarIconName }> = {
  HEALTH: { linear: 'heart-linear', bold: 'heart-bold' },
  HEALTH_TOP_UP: { linear: 'heart-pulse-linear', bold: 'heart-pulse-bold' },
  MOTOR: { linear: 'scooter-linear', bold: 'scooter-bold' },
  FIRE: { linear: 'fire-linear', bold: 'fire-bold' },
  HOME: { linear: 'home-angle-linear', bold: 'home-angle-bold' },
  WAREHOUSE: { linear: 'buildings-3-linear', bold: 'buildings-3-bold' },
  TRAVEL: { linear: 'global-linear', bold: 'global-bold' },
  PA: { linear: 'bone-linear', bold: 'bone-bold' },
  LIFE: { linear: 'hand-heart-linear', bold: 'hand-heart-bold' },
}

export function PolicyIcon({ type, size = 16, active }: { type: PolicyType | string; size?: number; active?: boolean }) {
  const i = POLICY_ICONS[type as PolicyType]
  return <Icon name={i ? (active ? i.bold : i.linear) : active ? 'shield-bold' : 'shield-linear'} size={size} />
}

export function AgencyLogo({ agency, small }: { agency?: Agency | null; small?: boolean }) {
  const [broken, setBroken] = useState(false)
  if (!agency) return null
  const label = (agency.shortName || agency.name)
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase()
  if (agency.logoUrl && !broken)
    return (
      <span className={`agency-logo${small ? ' sm' : ''}`} title={agency.name}>
        <img src={agency.logoUrl} alt={agency.shortName || agency.name} onError={() => setBroken(true)} />
      </span>
    )
  return (
    <span className={`agency-logo${small ? ' sm' : ''}`} style={{ background: agency.brandColor || '#007AFF' }} title={agency.name}>
      {label}
    </span>
  )
}

export function useUnreadCount() {
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    const load = () => api<{ count: number }>('/api/notifications/unread-count').then((r) => alive && setN(r.count)).catch(() => {})
    load()
    const t = setInterval(load, 60000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])
  return n
}

export function TopHeader({ title }: { title: string }) {
  const nav = useNavigate()
  const { user } = useAuth()
  const unread = useUnreadCount()
  return (
    <header className="top-header">
      <h1>{title}</h1>
      <div className="header-actions">
        <button className="circle-btn" aria-label="Notifications" onClick={() => nav('/notifications')}>
          <Icon name="bell-linear" size={20} />
          {unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
        </button>
        <button className="avatar-btn" aria-label="Profile" onClick={() => nav('/profile')}>
          {user?.pictureUrl ? <img src={user.pictureUrl} alt="" referrerPolicy="no-referrer" /> : user?.avatarInitial || 'M'}
        </button>
      </div>
    </header>
  )
}

export function NavHeader({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const nav = useNavigate()
  return (
    <header className="nav-header">
      <button className="circle-btn" aria-label="Back" onClick={onBack || (() => (history.length > 1 ? nav(-1) : nav('/')))}>
        <Icon name="alt-arrow-left-linear" size={22} />
      </button>
      <h2>{title}</h2>
      <div className="right">{right}</div>
    </header>
  )
}

export function SearchBar({ value, onChange, onSubmit, trailing, autoFocus }: {
  value: string
  onChange: (v: string) => void
  onSubmit?: () => void
  trailing?: ReactNode
  autoFocus?: boolean
}) {
  return (
    <form className="search-row" onSubmit={(e) => { e.preventDefault(); onSubmit?.() }}>
      <label className="search">
        <Icon name="magnifier-linear" size={18} />
        <input value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} placeholder="Search client, company or policy no." />
      </label>
      {trailing}
    </form>
  )
}


/** Pins header + search/filter chrome inside the page scroll container (iOS-safe sticky). */
export function StickyChrome({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const page = el.closest('.page') as HTMLElement | null
    const scroller: HTMLElement | Window = page || window
    const update = () => {
      const y = scroller instanceof Window ? (window.scrollY || document.documentElement.scrollTop) : scroller.scrollTop
      setScrolled(y > 1)
      const h = `${el.offsetHeight}px`
      el.style.setProperty('--sticky-chrome-h', h)
      if (page) page.style.setProperty('--sticky-chrome-h', h)
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => { scroller.removeEventListener('scroll', update); ro.disconnect() }
  }, [])
  return <div ref={ref} className={`sticky-chrome${scrolled ? ' is-scrolled' : ''}`} data-testid="sticky-chrome">{children}</div>
}

export function BottomNav() {
  const items = [
    { to: '/', label: 'Home', icon: 'home-2-linear', active: 'home-2-bold', end: true },
    { to: '/clients', label: 'Clients', icon: 'users-group-rounded-linear', active: 'users-group-rounded-bold' },
    { to: '/renewals', label: 'Renewals', icon: 'clock-circle-linear', active: 'clock-circle-bold' },
    { to: '/reports', label: 'Reports', icon: 'chart-2-linear', active: 'chart-2-bold' },
    { to: '/resources', label: 'Resources', icon: 'box-linear', active: 'box-bold' },
  ] satisfies { to: string; label: string; icon: SolarIconName; active: SolarIconName; end?: boolean }[]
  return (
    <nav className="bottom-nav">
      {items.map(({ to, label, icon, active, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}>
          {({ isActive }) => (
            <>
              <Icon name={isActive ? active : icon} size={24} />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

export function Sheet({ title, onClose, children, left, right, className }: {
  title?: string
  onClose: () => void
  children: ReactNode
  left?: ReactNode
  right?: ReactNode
  className?: string
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="backdrop" onClick={onClose}>
      <div className={className ? `sheet ${className}` : 'sheet'} onClick={(e) => e.stopPropagation()} role="dialog">
        <div className="handle" />
        {title && (
          <div className="sheet-head">
            <div>{left}</div>
            <h3>{title}</h3>
            <div style={{ justifySelf: 'end' }}>{right}</div>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

/** Small anchored popover (Month filter / Sort popups). */
export function Popover({ anchor, onClose, children, width = 200 }: {
  anchor: HTMLElement | null
  onClose: () => void
  children: ReactNode
  width?: number
}) {
  const r = anchor?.getBoundingClientRect()
  const left = r ? Math.min(r.left, window.innerWidth - width - 12) : 16
  const top = r ? r.bottom + 6 : 100
  return (
    <div className="popover-layer" onClick={onClose}>
      <div className="popover" style={{ left, top, width }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}

export function Check({ on }: { on: boolean }) {
  return (
    <span className={`checkbox${on ? ' on' : ''}`}>
      {on && (
        <Icon name="check-bold" size={14} />
      )}
    </span>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`toggle${on ? ' on' : ''}`} onClick={() => onChange(!on)} />
}

let toastTimer: number | undefined
export function toast(msg: string, error = false) {
  document.querySelectorAll('.toast').forEach((n) => n.remove())
  const el = document.createElement('div')
  el.className = `toast${error ? ' error' : ''}`
  el.textContent = msg
  document.body.appendChild(el)
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el.remove(), 2800)
}

export function Spinner() {
  return <div className="spinner" />
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)
  const run = () => {
    const id = ++seq.current
    setLoading(true)
    fn()
      .then((d) => id === seq.current && (setData(d), setError(null)))
      .catch((e) => id === seq.current && setError(e.message))
      .finally(() => id === seq.current && setLoading(false))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(run, deps)
  return { data, error, loading, reload: run, setData }
}

export { WhatsAppIcon, GoogleG } from './icons/BrandIcons'
