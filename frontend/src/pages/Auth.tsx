import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { GoogleLogin } from '@react-oauth/google'
import { Icon } from '../icons/Icon'
import { api } from '../api'
import { useAuth } from '../auth'
import type { User } from '../types'
import { WelcomeTiles } from '../components/WelcomeTiles'
import { GoogleG, NavHeader, Sheet, toast } from '../ui'

type Session = { token: string; user: User; onboardingComplete: boolean }

export function GetStarted() {
  const { config, signIn } = useAuth()
  const nav = useNavigate()
  const [devOpen, setDevOpen] = useState(false)
  const [email, setEmail] = useState(config?.devLoginDefaultEmail || '')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const done = (s: Session) => {
    signIn(s.token, s.user)
    nav(s.onboardingComplete ? '/' : '/onboarding/mobile', { replace: true })
  }
  const google = async (credential?: string) => {
    if (!credential) return toast('Google sign-in was cancelled', true)
    try {
      done(await api<Session>('/api/auth/google', { body: { idToken: credential } }))
    } catch (e: any) {
      toast(e.message, true)
    }
  }
  const dev = async () => {
    setBusy(true)
    try {
      done(await api<Session>('/api/auth/dev-login', { body: { email, name } }))
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="welcome">
      <div className="welcome-art">
        <div className="logo"><img src="/assets/welcome-logo@2x.png" width={158} height={32} alt="Insurewise by Jagdish J. Thakkar" /></div>
        <WelcomeTiles />
        <div className="welcome-copy">
          <h1>Your insurance<br />operations, simplified.</h1>
          <p>A simple way to manage clients, policies, renewals, and essential resources.</p>
        </div>
        <div className="cta">
          {config?.googleEnabled ? (
            <div className="google-wrap">
              <button type="button" className="btn btn-black welcome-google-btn" tabIndex={-1} aria-hidden>
                <GoogleG size={20} /> Sign in with Google
              </button>
              <div className="welcome-google-official">
                <GoogleLogin
                  onSuccess={(r) => google(r.credential)}
                  onError={() => toast('Google sign-in failed', true)}
                  theme="filled_black"
                  shape="pill"
                  size="large"
                  text="signin_with"
                  width="328"
                />
              </div>
            </div>
          ) : (
            <button className="btn btn-black welcome-google-btn" onClick={() => setDevOpen(true)}>
              <GoogleG size={20} /> Sign in with Google
            </button>
          )}
          {config?.devLoginEnabled && (
            <button type="button" className="welcome-dev" onClick={() => setDevOpen(true)}>Developer login</button>
          )}
          {!config && <div className="dev-note" style={{ color: 'var(--danger)' }}>Can’t reach the backend on :8080. Is it running?</div>}
        </div>
      </div>

      {devOpen && (
        <Sheet title="Developer login" onClose={() => setDevOpen(false)}>
          <div className="dev-banner">
            For local testing only. Uses no Google account. The default email owns the seeded demo data. Disable with
            DEV_LOGIN_ENABLED=false.
          </div>
          <div className="form" style={{ padding: 0 }}>
            <div className="field">
              <label>Email<span className="req">*</span></label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div className="field">
              <label>Name (new accounts only)</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
            </div>
            <button className="btn btn-primary" disabled={busy || !email} onClick={dev}>
              {busy ? 'Signing in…' : 'Continue'}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

export function VerifyMobile() {
  const nav = useNavigate()
  const { user } = useAuth()
  const [mobile, setMobile] = useState(user?.mobile || '')
  const [busy, setBusy] = useState(false)
  const valid = mobile.replace(/\D/g, '').length === 10
  const send = async () => {
    setBusy(true)
    try {
      const r = await api<{ devOtp?: string }>('/api/auth/mobile/send-otp', { body: { mobile, countryCode: '+91' } })
      nav('/onboarding/otp', { state: { mobile, devOtp: r.devOtp } })
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <NavHeader title="" onBack={() => nav('/welcome')} />
      <div className="onb">
        <h1>Verify your mobile number</h1>
        <p className="sub">We’ll send a 6-digit code to confirm it’s you.</p>
        <div className="field">
          <label>Mobile No.<span className="req">*</span></label>
          <div className="prefix-wrap">
            <span className="prefix">+91</span>
            <input className="input" inputMode="numeric" maxLength={10} autoFocus value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} placeholder="99204 56789" />
          </div>
        </div>
      </div>
      <div className="bottom-cta">
        <button className="btn btn-primary" disabled={!valid || busy} onClick={send}>{busy ? 'Sending…' : 'Send OTP'}</button>
        <button className="btn-ghost" onClick={() => nav('/onboarding/details')}>Skip for now</button>
      </div>
    </>
  )
}

export function OtpPage() {
  const nav = useNavigate()
  const loc = useLocation() as { state?: { mobile?: string; devOtp?: string } }
  const [devOtp, setDevOtp] = useState(loc.state?.devOtp)
  const mobile = loc.state?.mobile || ''
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const [busy, setBusy] = useState(false)
  const { refresh } = useAuth()

  useEffect(() => {
    if (!mobile) nav('/onboarding/mobile', { replace: true })
  }, [mobile, nav])

  const set = (i: number, v: string) => {
    const d = v.replace(/\D/g, '')
    if (d.length > 1) {
      const all = d.slice(0, 6).split('')
      setDigits([...all, ...Array(6 - all.length).fill('')])
      refs.current[Math.min(all.length, 5)]?.focus()
      return
    }
    const next = [...digits]
    next[i] = d
    setDigits(next)
    if (d && i < 5) refs.current[i + 1]?.focus()
  }
  const verify = async () => {
    setBusy(true)
    try {
      await api('/api/auth/mobile/verify-otp', { body: { otp: digits.join('') } })
      await refresh()
      nav('/onboarding/details')
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  const resend = async () => {
    const r = await api<{ devOtp?: string }>('/api/auth/mobile/send-otp', { body: { mobile, countryCode: '+91' } })
    setDevOtp(r.devOtp)
    toast('A new code was sent')
  }
  return (
    <>
      <NavHeader title="" />
      <div className="onb">
        <h1>Enter OTP</h1>
        <p className="sub">Enter the 6-digit code sent to +91 {mobile}</p>
        {devOtp && <div className="dev-banner">No SMS provider is configured. Dev code: <b>{devOtp}</b></div>}
        <div className="otp">
          {digits.map((d, i) => (
            <input key={i} ref={(el) => { refs.current[i] = el }} value={d} inputMode="numeric" maxLength={6} autoFocus={i === 0}
              onChange={(e) => set(i, e.target.value)}
              onKeyDown={(e) => e.key === 'Backspace' && !digits[i] && i > 0 && refs.current[i - 1]?.focus()} />
          ))}
        </div>
        <p className="hint" style={{ marginTop: 16 }}>
          Didn’t get it? <button className="link-btn" onClick={resend}>Resend code</button>
        </p>
      </div>
      <div className="bottom-cta">
        <button className="btn btn-primary" disabled={digits.join('').length !== 6 || busy} onClick={verify}>Verify</button>
      </div>
    </>
  )
}

export function ConfirmDetails({ editMode }: { editMode?: boolean }) {
  const nav = useNavigate()
  const { user, refresh } = useAuth()
  const [fullName, setFullName] = useState(user?.fullName || '')
  const [email, setEmail] = useState(user?.email || '')
  const [mobile, setMobile] = useState(user?.mobile || '')
  const [verified, setVerified] = useState(!!user?.emailVerified)
  const [busy, setBusy] = useState(false)
  const emailChanged = email.trim().toLowerCase() !== (user?.email || '').toLowerCase()

  const verify = async () => {
    await api('/api/users/me/email/verify', { method: 'POST' })
    setVerified(true)
    toast('Email verified')
  }
  const submit = async () => {
    setBusy(true)
    try {
      await api('/api/users/me', { method: 'PUT', body: { fullName, email, mobile: editMode ? mobile : undefined } })
      await refresh()
      toast(editMode ? 'Profile updated' : 'Welcome to Insurewise!')
      nav(editMode ? '/profile' : '/', { replace: true })
    } catch (e: any) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <NavHeader title={editMode ? 'Edit Profile' : ''} />
      <div className="onb">
        {!editMode && (
          <>
            <h1>Confirm your details</h1>
            <p className="sub">Please review and confirm your personal details.</p>
          </>
        )}
        <div className="form" style={{ padding: 0 }}>
          <div className="field">
            <label>Full Name<span className="req">*</span></label>
            <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" />
          </div>
          <div className="field">
            <label>Email ID</label>
            <div className="input-wrap">
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <span className="trail">
                {verified && !emailChanged ? (<><Icon name="verified-check-linear" size={16} /> Verified</>) : (
                  <button type="button" style={{ color: 'var(--success)', fontWeight: 600 }} onClick={verify} disabled={emailChanged}>Verify</button>
                )}
              </span>
            </div>
          </div>
          {editMode && (
            <div className="field">
              <label>Mobile No.</label>
              <input className="input" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} />
            </div>
          )}
        </div>
      </div>
      <button className="submit-bar" disabled={!fullName.trim() || busy} onClick={submit}>{editMode ? 'SAVE' : 'SUBMIT'}</button>
    </>
  )
}
