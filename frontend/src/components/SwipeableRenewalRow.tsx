import { createContext, useCallback, useContext, useEffect, useRef, useState, type MouseEvent as REMouseEvent, type PointerEvent as REPointerEvent, type ReactNode } from 'react'
import { Icon } from '../icons/Icon'
import { daysLeftLabel, typeLabel } from '../format'
import type { Policy } from '../types'
import { AgencyLogo, PolicyIcon } from '../ui'

const ACTIONS_W = 152
const SNAP = 0.4
const VELOCITY = 0.45 // px/ms
const AXIS = 8
const SPRING_MS = 250

type SwipeCtx = { openId: number | null; setOpenId: (id: number | null) => void }
const SwipeContext = createContext<SwipeCtx>({ openId: null, setOpenId: () => {} })

export function SwipeGroup({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<number | null>(null)
  useEffect(() => {
    const close = () => setOpenId(null)
    const onPointer = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null
      if (t?.closest('[data-swipe-row]')) return
      close()
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('pointerdown', onPointer, true)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('pointerdown', onPointer, true)
    }
  }, [])
  return <SwipeContext.Provider value={{ openId, setOpenId }}>{children}</SwipeContext.Provider>
}

export function RenewalRow({ p, onClick, onNudge }: { p: Policy; onClick: () => void; onNudge?: (p: Policy) => void }) {
  const urgent = p.daysLeft !== null && p.daysLeft <= 7
  return (
    <div className="row" role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => e.key === 'Enter' && onClick()}>
      <span className="initials">{p.clientInitials}</span>
      <span className="grow">
        <div className="title">{p.clientName}</div>
        <div className="meta">
          <PolicyIcon type={p.policyType} size={15} /> {typeLabel(p.policyType)}
          <span className="dot" />
          <span className={p.status === 'RENEWED' ? 'ok' : urgent || p.status === 'EXPIRED' ? 'urgent' : ''}>{daysLeftLabel(p.daysLeft, p.status)}</span>
        </div>
      </span>
      <AgencyLogo agency={p.agency} small />
      {onNudge && p.status !== 'RENEWED' && p.status !== 'LAPSED' && (
        <button className="icon-circle nudge-btn" aria-label={`Send renewal nudge to ${p.clientName}`} title="Send renewal nudge"
          onClick={(e) => { e.stopPropagation(); onNudge(p) }}>
          <Icon name="plain-linear" size={16} />
        </button>
      )}
    </div>
  )
}

export function SwipeableRenewalRow({
  p,
  onOpen,
  onNudge,
  onMore,
  onRenewed,
}: {
  p: Policy
  onOpen: () => void
  onNudge?: (p: Policy) => void
  onMore: (p: Policy) => void
  onRenewed: (p: Policy) => void
}) {
  const { openId, setOpenId } = useContext(SwipeContext)
  const open = openId === p.id
  const [reveal, setReveal] = useState(0)
  const revealRef = useRef(0)
  const startX = useRef(0)
  const startY = useRef(0)
  const startReveal = useRef(0)
  const lastX = useRef(0)
  const lastT = useRef(0)
  const velocity = useRef(0)
  const axis = useRef<'x' | 'y' | null>(null)
  const dragging = useRef(false)
  const ignoreClick = useRef(false)
  const frontRef = useRef<HTMLDivElement>(null)

  const setRevealNow = (v: number, animate: boolean) => {
    revealRef.current = v
    const el = frontRef.current
    if (el) {
      el.style.transition = animate ? `transform ${SPRING_MS}ms cubic-bezier(0.2, 0.85, 0.25, 1)` : 'none'
      el.style.transform = `translate3d(${-v}px,0,0)`
    }
    setReveal(v)
  }

  useEffect(() => {
    if (!dragging.current) setRevealNow(open ? ACTIONS_W : 0, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    const el = frontRef.current
    if (!el) return
    const move = (e: TouchEvent) => {
      if (dragging.current && axis.current === 'x') e.preventDefault()
    }
    el.addEventListener('touchmove', move, { passive: false })
    return () => el.removeEventListener('touchmove', move)
  }, [])

  const rubber = (v: number) => {
    if (v < 0) return v * 0.25
    if (v > ACTIONS_W) return ACTIONS_W + (v - ACTIONS_W) * 0.25
    return v
  }

  const snap = (v: number, vel: number) => {
    const shouldOpen = vel > VELOCITY || (vel > -VELOCITY && v > ACTIONS_W * SNAP)
    const next = shouldOpen ? ACTIONS_W : 0
    setOpenId(shouldOpen ? p.id : (openId === p.id ? null : openId))
    setRevealNow(next, true)
  }

  const onPointerDown = (e: REPointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    dragging.current = true
    axis.current = null
    startX.current = e.clientX
    startY.current = e.clientY
    startReveal.current = revealRef.current
    lastX.current = e.clientX
    lastT.current = e.timeStamp
    velocity.current = 0
    frontRef.current?.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: REPointerEvent) => {
    if (!dragging.current) return
    const dx = e.clientX - startX.current
    const dy = e.clientY - startY.current
    if (!axis.current) {
      if (Math.abs(dx) < AXIS && Math.abs(dy) < AXIS) return
      axis.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (axis.current === 'y') {
        dragging.current = false
        return
      }
    }
    if (axis.current !== 'x') return
    e.preventDefault()
    const dt = e.timeStamp - lastT.current
    if (dt >= 8) velocity.current = (lastX.current - e.clientX) / dt
    lastX.current = e.clientX
    lastT.current = e.timeStamp
    // left swipe increases reveal
    setRevealNow(rubber(startReveal.current - dx), false)
  }

  const onPointerUp = () => {
    if (!dragging.current) return
    dragging.current = false
    if (axis.current === 'x') {
      ignoreClick.current = true
      snap(revealRef.current, velocity.current)
    } else if (open) {
      ignoreClick.current = true
    }
    axis.current = null
  }

  const onClickCapture = (e: REMouseEvent) => {
    if (ignoreClick.current) {
      e.preventDefault()
      e.stopPropagation()
      ignoreClick.current = false
      return
    }
    if (open) {
      e.preventDefault()
      e.stopPropagation()
      setOpenId(null)
      setRevealNow(0, true)
    }
  }

  const openRow = useCallback(() => {
    if (open) {
      setOpenId(null)
      setRevealNow(0, true)
      return
    }
    onOpen()
  }, [open, onOpen, setOpenId])

  if (p.status === 'RENEWED') {
    return <div className="swipe-renewal is-static" data-testid="renewal-row"><RenewalRow p={p} onClick={onOpen} /></div>
  }

  return (
    <div className={`swipe-renewal${open || reveal > 4 ? ' is-open' : ''}`} data-swipe-row data-testid="swipe-renewal" data-open={open ? 'true' : 'false'}>
      <div className="swipe-actions" aria-hidden={!open}>
        <button
          type="button"
          className="swipe-action swipe-action-more"
          data-testid="swipe-more"
          tabIndex={open ? 0 : -1}
          onClick={() => { setOpenId(null); setRevealNow(0, true); onMore(p) }}
        >
          <Icon name="menu-dots-bold" size={24} />
          More
        </button>
        <button
          type="button"
          className="swipe-action swipe-action-renewed"
          data-testid="swipe-renewed"
          tabIndex={open ? 0 : -1}
          onClick={() => { setOpenId(null); setRevealNow(0, true); onRenewed(p) }}
        >
          <Icon name="check-circle-bold" size={24} />
          Renewed
        </button>
      </div>
      <div
        ref={frontRef}
        className="swipe-front"
        style={{ transform: `translate3d(${-reveal}px,0,0)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
      >
        <RenewalRow p={p} onClick={openRow} onNudge={onNudge} />
      </div>
    </div>
  )
}
