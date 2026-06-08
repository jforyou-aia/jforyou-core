import type { ReactNode } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { FullPageSpinner } from '@/components/FullPageSpinner'

export function AuthReadyGate({ children }: { children: ReactNode }) {
  const { authReady } = useAuth()
  if (!authReady) {
    return <FullPageSpinner label="Loading CyberCommand" />
  }
  return <>{children}</>
}
