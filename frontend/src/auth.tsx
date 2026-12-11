import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, getToken, setToken } from './api'
import type { AuthConfig, Settings, User } from './types'

interface AuthState {
  user: User | null
  settings: Settings | null
  config: AuthConfig | null
  loading: boolean
  signIn: (token: string, user: User) => void
  signOut: () => void
  refresh: () => Promise<void>
  setSettings: (s: Settings) => void
}

const Ctx = createContext<AuthState>(null as unknown as AuthState)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children, config }: { children: ReactNode; config: AuthConfig | null }) {
  const [user, setUser] = useState<User | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(!!getToken())

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const me = await api<{ user: User; settings: Settings }>('/api/auth/me')
      setUser(me.user)
      setSettings(me.settings)
    } catch {
      setToken(null)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const signIn = (token: string, u: User) => {
    setToken(token)
    setUser(u)
    refresh()
  }
  const signOut = () => {
    api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setToken(null)
    setUser(null)
    setSettings(null)
    try {
      ;(window as any).google?.accounts?.id?.disableAutoSelect?.()
    } catch {}
  }

  return (
    <Ctx.Provider value={{ user, settings, config, loading, signIn, signOut, refresh, setSettings }}>{children}</Ctx.Provider>
  )
}
