import type { PermissionLevel, UserRole } from './types'

const ROLE_RANK: Record<UserRole, number> = {
  viewer: 1,
  analyst: 2,
  admin: 3,
}

export function hasRoleAccess(actual: UserRole, required: PermissionLevel): boolean {
  return ROLE_RANK[actual] >= ROLE_RANK[required]
}
