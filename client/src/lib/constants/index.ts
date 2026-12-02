import type { BadgeVariant } from '@/components/ui/badge'
import type * as Api from '@/lib/api-client/types'

// Enums, labels and badge variants live here, in ONE place. Never redeclare a
// STATUS_STYLES / LABELS map in a route or component; read these (or <StatusBadge>).
// Values must match the server's validation rules (and the Resource's `@scramble-return`).

export type Option<T extends string = string> = { value: T; label: string }

// ---- Projects ---------------------------------------------------------------------
export const PROJECT_STATUSES = ['draft', 'active', 'archived'] as const satisfies readonly Api.ProjectStatus[]
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  archived: 'Archived',
}
export const PROJECT_STATUS_STYLES: Record<ProjectStatus, BadgeVariant> = {
  draft: 'outline',
  active: 'default',
  archived: 'secondary',
}

// ---- Roles ------------------------------------------------------------------------
export const ROLES = ['admin', 'member'] as const satisfies readonly Api.Role[]
export type Role = (typeof ROLES)[number]
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  member: 'Member',
}
export const ROLE_STYLES: Record<Role, BadgeVariant> = {
  admin: 'default',
  member: 'secondary',
}

// ---- Invites (staff) ----------------------------------------------------------------
export const INVITE_STATUSES = ['pending', 'used', 'expired', 'revoked'] as const satisfies readonly Api.InviteStatus[]
export type InviteStatus = (typeof INVITE_STATUSES)[number]
export const INVITE_STATUS_LABELS: Record<InviteStatus, string> = {
  pending: 'Pending',
  used: 'Used',
  expired: 'Expired',
  revoked: 'Revoked',
}
export const INVITE_STATUS_STYLES: Record<InviteStatus, BadgeVariant> = {
  pending: 'default',
  used: 'secondary',
  expired: 'outline',
  revoked: 'destructive',
}

// ---- Helpers ----------------------------------------------------------------------
/** `<NativeSelect options={toOptions(PROJECT_STATUSES, PROJECT_STATUS_LABELS)} />` */
export const toOptions = <T extends string>(values: readonly T[], labels: Record<T, string>): Option<T>[] =>
  values.map((value) => ({ value, label: labels[value] }))

/** Fallback label for a value no map knows: "in_progress" → "In progress". */
export const humanize = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
