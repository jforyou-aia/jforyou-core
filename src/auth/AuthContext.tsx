import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session, Subscription } from '@supabase/supabase-js'
import { supabase, AZURE_AD_OAUTH_SCOPES } from '@/lib/supabase'
import type { AppUser } from './types'
import { resolveAppUser } from './resolveAppUser'
import type { AuthContextValue } from './types'

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const subscriptionRef = useRef<Subscription | null>(null)

  useEffect(() => {
    let cancelled = false
    let didFire = false

    const applySession = (session: Session | null) => {
      if (cancelled) return
      const resolved = resolveAppUser(session)
      setUser(resolved)
    }

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return
      if (!didFire) {
        didFire = true
        setAuthReady(true)
      }
      applySession(data.session)
    })

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!didFire) {
        didFire = true
        setAuthReady(true)
      }
      applySession(session)
    })
    subscriptionRef.current = data.subscription

    return () => {
      cancelled = true
      subscriptionRef.current?.unsubscribe()
      subscriptionRef.current = null
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      authReady,
      user,
      isAuthenticated: user !== null,
      signInWithAzureAd: async () => {
        await supabase.auth.signInWithOAuth({
          provider: 'azure',
          options: {
            scopes: AZURE_AD_OAUTH_SCOPES,
            redirectTo: `${window.location.origin}/auth/callback`,
          },
        })
      },
      signOut: async () => {
        await supabase.auth.signOut()
        setUser(null)
      },
    }),
    [authReady, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
