import type { BadgeVariant } from '@/components/ui/badge'
import type * as Api from '@/lib/api-client/types'

// Enums, labels and badge variants live here, in ONE place. Never redeclare a
// STATUS_STYLES / LABELS map in a route or component; read these (or <StatusBadge>).
// Values must match the server's validation rules (and the Resource's `@scramble-return`).

export type Option<T extends string = string> = { value: T; label: string }

// ---- Agency roles -----------------------------------------------------------------
/** Highest first: the members list is sorted this way too. */
export const AGENCY_ROLES = ['owner', 'admin', 'member'] as const satisfies readonly Api.AgencyRole[]
export type AgencyRole = (typeof AGENCY_ROLES)[number]
export const AGENCY_ROLE_LABELS: Record<AgencyRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
}
export const AGENCY_ROLE_STYLES: Record<AgencyRole, BadgeVariant> = {
  owner: 'default',
  admin: 'secondary',
  member: 'outline',
}
/** The roles an agency invite can grant (ownership is handed over on the members page). */
export const INVITE_ROLES = ['admin', 'member'] as const satisfies readonly AgencyRole[]
/** Owners and admins manage the agency: members, invites, workspaces, settings. */
export const canManage = (role: AgencyRole | null | undefined): boolean => role === 'owner' || role === 'admin'

// ---- Invites ----------------------------------------------------------------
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

// ---- API tokens ---------------------------------------------------------------------
/** How long a new API token lasts, in days (StoreApiTokenRequest::LIFETIMES). */
export const TOKEN_LIFETIMES = ['30', '90', '365'] as const
export type TokenLifetime = (typeof TOKEN_LIFETIMES)[number]
export const TOKEN_LIFETIME_LABELS: Record<TokenLifetime, string> = {
  '30': '30 days',
  '90': '90 days',
  '365': '1 year',
}
export const DEFAULT_TOKEN_LIFETIME: TokenLifetime = '90'

// ---- Helpers ----------------------------------------------------------------------
/** `<NativeSelect options={toOptions(AGENCY_ROLES, AGENCY_ROLE_LABELS)} />` */
export const toOptions = <T extends string>(values: readonly T[], labels: Record<T, string>): Option<T>[] =>
  values.map((value) => ({ value, label: labels[value] }))

/** Fallback label for a value no map knows: "in_progress" → "In progress". */
export const humanize = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

// ---- Workspace images -------------------------------------------------------------------
// Must match config/builder.php (asset_max_kb, asset_quota_mb) and StoreAssetRequest.
/** The image types an upload accepts (by content on the server; by the file's type here). */
export const ASSET_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const
export const ASSET_TYPE_LABEL = 'JPEG, PNG, GIF or WebP'
/** Largest image, in bytes (2 MB). */
export const ASSET_MAX_BYTES = 2 * 1024 * 1024
/** Largest side of an image, in pixels. */
export const ASSET_MAX_SIDE = 4000
/** What a workspace's images may add up to, in bytes (50 MB). */
export const ASSET_QUOTA_BYTES = 50 * 1024 * 1024
