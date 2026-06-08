export type UserRole = 'admin' | 'analyst' | 'viewer'

export type PermissionLevel = UserRole

export interface AppUser {
  id: string
  email: string
  displayName: string
  role: UserRole
  tenantId: string
}

export type AuthReadyState =
  | { kind: 'initializing' }
  | { kind: 'ready'; user: AppUser | null }

export interface AuthContextValue {
  authReady: boolean
  user: AppUser | null
  isAuthenticated: boolean
  signInWithAzureAd: () => Promise<void>
  signOut: () => Promise<void>
}
