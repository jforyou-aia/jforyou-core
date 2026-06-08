import type { Session } from '@supabase/supabase-js'
import type { AppUser, UserRole } from './types'

interface AppMetadata {
  role?: UserRole
  tenant_id?: string
  full_name?: string
}

const DEFAULT_ROLE: UserRole = 'viewer'
const DEFAULT_TENANT = '00000000-0000-0000-0000-000000000000'

function readRole(metadata: AppMetadata | undefined): UserRole {
  if (!metadata) return DEFAULT_ROLE
  const candidate = metadata.role
  if (candidate === 'admin' || candidate === 'analyst' || candidate === 'viewer') {
    return candidate
  }
  return DEFAULT_ROLE
}

function readTenantId(metadata: AppMetadata | undefined): string {
  return metadata?.tenant_id ?? DEFAULT_TENANT
}

function readDisplayName(
  email: string | undefined,
  metadata: AppMetadata | undefined,
  userMetadata: { full_name?: string; name?: string } | undefined,
): string {
  if (userMetadata?.full_name) return userMetadata.full_name
  if (userMetadata?.name) return userMetadata.name
  if (metadata?.full_name) return metadata.full_name
  if (email) return email
  return 'Unknown User'
}

export function resolveAppUser(session: Session | null): AppUser | null {
  if (!session?.user) return null
  const metadata = session.user.app_metadata as AppMetadata | undefined
  const userMetadata = session.user.user_metadata as
    | { full_name?: string; name?: string }
    | undefined
  return {
    id: session.user.id,
    email: session.user.email ?? '',
    displayName: readDisplayName(session.user.email, metadata, userMetadata),
    role: readRole(metadata),
    tenantId: readTenantId(metadata),
  }
}
