import type { ReactElement } from 'react'

import type { Permission } from '@/store'
import { useAuth } from '@/store'

import { AccessDenied } from './AccessDenied'

/** Renders a role-aware access panel instead of the protected module. */
export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission
  children: ReactElement
}) {
  const { can } = useAuth()

  if (!can(permission)) {
    return <AccessDenied permission={permission} />
  }

  return children
}
