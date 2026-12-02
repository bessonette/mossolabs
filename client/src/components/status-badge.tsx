import { Badge, type BadgeVariant } from '@/components/ui/badge'
import {
  AGENCY_ROLE_LABELS, AGENCY_ROLE_STYLES,
  BILLING_STATUS_LABELS, BILLING_STATUS_STYLES,
  GRANT_STATE_LABELS, GRANT_STATE_STYLES,
  INVITE_STATUS_LABELS, INVITE_STATUS_STYLES,
  humanize,
} from '@/lib/constants'

/** Add a kind here (and its maps in lib/constants) for every new enum the UI shows as a badge. */
const MAPS = {
  /** AgencyRole: someone's role in one agency. */
  role: { labels: AGENCY_ROLE_LABELS, styles: AGENCY_ROLE_STYLES },
  invite: { labels: INVITE_STATUS_LABELS, styles: INVITE_STATUS_STYLES },
  /** BillingStatus: where an agency's plan stands. */
  billing: { labels: BILLING_STATUS_LABELS, styles: BILLING_STATUS_STYLES },
  /** GrantState: a staff grant, active, ended or revoked. */
  grant: { labels: GRANT_STATE_LABELS, styles: GRANT_STATE_STYLES },
} satisfies Record<string, { labels: Record<string, string>; styles: Record<string, BadgeVariant> }>

export type BadgeKind = keyof typeof MAPS

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Which enum this value belongs to; picks the label + variant maps. */
  kind: BadgeKind
  /** Raw enum value from the API (e.g. "owner"). null/undefined render a neutral "—". */
  value: string | null | undefined
}

/**
 * The Badge for every domain enum (agency role, invite status, billing status). The word is the state, so colour is
 * never the only signal; unknown values still render, humanised, as an outline badge.
 */
export function StatusBadge({ kind, value, ...props }: StatusBadgeProps) {
  const labels: Record<string, string> = MAPS[kind].labels
  const styles: Record<string, BadgeVariant> = MAPS[kind].styles
  const label = value ? labels[value] ?? humanize(value) : '—'
  const variant = value ? styles[value] ?? 'outline' : 'outline'
  return (
    <Badge variant={variant} data-kind={kind} data-value={value ?? ''} {...props}>
      {label}
    </Badge>
  )
}

export const RoleBadge = (p: Omit<StatusBadgeProps, 'kind'>) => <StatusBadge kind="role" {...p} />
export const InviteStatusBadge = (p: Omit<StatusBadgeProps, 'kind'>) => <StatusBadge kind="invite" {...p} />
