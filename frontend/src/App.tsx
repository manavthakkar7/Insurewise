import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { api } from './api'
import { AuthProvider, useAuth } from './auth'
import type { AuthConfig } from './types'
import { BottomNav, Spinner } from './ui'
import { ConfirmDetails, GetStarted } from './pages/Auth'
import Home from './pages/Home'
import { ClientDetails, ClientForm, ClientsList, PolicyForm } from './pages/Clients'
import Renewals from './pages/Renewals'
import Resources from './pages/Resources'
import { AddReminder, Reminders } from './pages/Reminders'
import Notifications from './pages/Notifications'
import Scan from './pages/Scan'
import BulkUpload from './pages/BulkUpload'
import Reports from './pages/Reports'
import NudgeTemplate from './pages/NudgeTemplate'
import { FamiliesList, FamilyView } from './pages/Families'
import { About, AddAgency, Agencies, FeedbackPage, Legal, NotificationSettings, Profile, Support } from './pages/Profile'

function RequireAuth({ children, allowOnboarding }: { children: ReactNode; allowOnboarding?: boolean }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/welcome" replace state={{ from: loc.pathname }} />
  if (!allowOnboarding && !user.onboardingComplete) return <Navigate to="/onboarding/details" replace />
  return <>{children}</>
}

function Tab({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <div className="page with-nav">{children}</div>
      <BottomNav />
    </RequireAuth>
  )
}

function Screen({ children, cta }: { children: ReactNode; cta?: boolean }) {
  return (
    <RequireAuth>
      <div className={`page${cta ? ' with-cta' : ''}`}>{children}</div>
    </RequireAuth>
  )
}

function Onb({ children }: { children: ReactNode }) {
  return (
    <RequireAuth allowOnboarding>
      <div className="page with-cta">{children}</div>
    </RequireAuth>
  )
}

function AppRoutes() {
  const { user, loading } = useAuth()
  return (
    <Routes>
      <Route path="/welcome" element={!loading && user ? <Navigate to={user.onboardingComplete ? '/' : '/onboarding/details'} replace /> : <GetStarted />} />
      <Route path="/onboarding/mobile" element={<Navigate to="/onboarding/details" replace />} />
      <Route path="/onboarding/otp" element={<Navigate to="/onboarding/details" replace />} />
      <Route path="/onboarding/details" element={<Onb><ConfirmDetails /></Onb>} />

      <Route path="/" element={<Tab><Home /></Tab>} />
      <Route path="/clients" element={<Tab><ClientsList /></Tab>} />
      <Route path="/renewals" element={<Tab><Renewals /></Tab>} />
      <Route path="/resources" element={<Tab><Resources /></Tab>} />

      <Route path="/clients/new" element={<Screen cta><ClientForm /></Screen>} />
      <Route path="/clients/:id" element={<Screen><ClientDetails /></Screen>} />
      <Route path="/clients/:id/edit" element={<Screen cta><ClientForm /></Screen>} />
      <Route path="/clients/:clientId/policies/new" element={<Screen cta><PolicyForm /></Screen>} />
      <Route path="/policies/:policyId/edit" element={<Screen cta><PolicyForm /></Screen>} />

      <Route path="/reminders" element={<Screen><Reminders /></Screen>} />
      <Route path="/reminders/new" element={<Screen cta><AddReminder /></Screen>} />
      <Route path="/reminders/:id/edit" element={<Screen cta><AddReminder /></Screen>} />
      <Route path="/scan" element={<Screen cta><Scan /></Screen>} />
      <Route path="/scan/bulk" element={<Screen><BulkUpload /></Screen>} />
      <Route path="/reports" element={<Tab><Reports /></Tab>} />
      <Route path="/families" element={<Screen><FamiliesList /></Screen>} />
      <Route path="/families/:id" element={<Screen><FamilyView /></Screen>} />
      <Route path="/profile/nudge-template" element={<Screen cta><NudgeTemplate /></Screen>} />
      <Route path="/notifications" element={<Screen><Notifications /></Screen>} />

      <Route path="/profile" element={<Screen><Profile /></Screen>} />
      <Route path="/profile/edit" element={<Screen cta><ConfirmDetails editMode /></Screen>} />
      <Route path="/profile/agencies" element={<Screen><Agencies /></Screen>} />
      <Route path="/profile/agencies/new" element={<Screen cta><AddAgency /></Screen>} />
      <Route path="/profile/agencies/:id/edit" element={<Screen cta><AddAgency /></Screen>} />
      <Route path="/profile/notifications" element={<Screen><NotificationSettings /></Screen>} />
      <Route path="/profile/support" element={<Screen><Support /></Screen>} />
      <Route path="/profile/feedback" element={<Screen cta><FeedbackPage /></Screen>} />
      <Route path="/profile/about" element={<Screen><About /></Screen>} />
      <Route path="/profile/about/terms" element={<Screen><Legal kind="terms" /></Screen>} />
      <Route path="/profile/about/privacy" element={<Screen><Legal kind="privacy" /></Screen>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  const [config, setConfig] = useState<AuthConfig | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    api<AuthConfig>('/api/auth/config')
      .then((c) => {
        const override = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
        if (!c.googleClientId && override) c = { ...c, googleClientId: override, googleEnabled: true }
        setConfig(c)
      })
      .catch(() => setConfig(null))
      .finally(() => setReady(true))
  }, [])
  if (!ready) return <div className="shell"><Spinner /></div>
  const tree = (
    <AuthProvider config={config}>
      <div className="shell">
        <AppRoutes />
      </div>
    </AuthProvider>
  )
  return config?.googleClientId ? <GoogleOAuthProvider clientId={config.googleClientId}>{tree}</GoogleOAuthProvider> : tree
}
