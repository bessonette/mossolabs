import { Badge, type BadgeVariant } from '@/components/ui/badge'
import {
  AGENCY_ROLE_LABELS, AGENCY_ROLE_STYLES,
  BILLING_STATUS_LABELS, BILLING_STATUS_STYLES,
  DELIVERABLE_FLAG_LABELS, DELIVERABLE_FLAG_STYLES,
  DELIVERABLE_KIND_LABELS, DELIVERABLE_KIND_STYLES,
  DELIVERABLE_STATUS_LABELS, DELIVERABLE_STATUS_STYLES,
  GRANT_STATE_LABELS, GRANT_STATE_STYLES,
  INVITE_STATUS_LABELS, INVITE_STATUS_STYLES,
  POPUP_KIND_LABELS, POPUP_KIND_STYLES,
  USAGE_INVOICE_STATUS_LABELS, USAGE_INVOICE_STATUS_STYLES,
  POPUP_STATUS_LABELS, POPUP_STATUS_STYLES,
  PROJECT_STATUS_LABELS, PROJECT_STATUS_STYLES,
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
  /** ProjectStatus: active, on hold, completed. */
  project: { labels: PROJECT_STATUS_LABELS, styles: PROJECT_STATUS_STYLES },
  /** DeliverableStatus: planned … delivered. */
  deliverable: { labels: DELIVERABLE_STATUS_LABELS, styles: DELIVERABLE_STATUS_STYLES },
  /** DeliverableKind: email, landing page, form, graphic, other. */
  kind: { labels: DELIVERABLE_KIND_LABELS, styles: DELIVERABLE_KIND_STYLES },
  /** DeliverableFlag: where a deliverable's tasks and status disagree. */
  flag: { labels: DELIVERABLE_FLAG_LABELS, styles: DELIVERABLE_FLAG_STYLES },
  /** PopupStatus: draft, live, paused. */
  popup: { labels: POPUP_STATUS_LABELS, styles: POPUP_STATUS_STYLES },
  /** PopupKind: pop-up, slide-in, top or bottom bar, full screen. */
  popupKind: { labels: POPUP_KIND_LABELS, styles: POPUP_KIND_STYLES },
  /** UsageInvoiceStatus: held, invoiced, waived, failed (staff). */
  usageInvoice: { labels: USAGE_INVOICE_STATUS_LABELS, styles: USAGE_INVOICE_STATUS_STYLES },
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
