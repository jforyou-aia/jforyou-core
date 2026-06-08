import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { FullPageSpinner } from '@/components/FullPageSpinner'
import { hasRoleAccess } from './permissions'
import type { PermissionLevel } from './types'

interface ProtectedRouteProps {
  requiredRole?: PermissionLevel
  children: React.ReactNode
}

export function ProtectedRoute({ requiredRole, children }: ProtectedRouteProps) {
  const { authReady, user } = useAuth()
  const location = useLocation()

  if (!authReady) {
    return <FullPageSpinner label="Verifying session" />
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />
  }

  if (requiredRole && !hasRoleAccess(user.role, requiredRole)) {
    return <Navigate to="/forbidden" replace />
  }

  return <>{children}</>
}
