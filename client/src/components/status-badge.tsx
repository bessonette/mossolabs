import { Badge, type BadgeVariant } from '@/components/ui/badge'
import {
  PROJECT_STATUS_LABELS, PROJECT_STATUS_STYLES,
  ROLE_LABELS, ROLE_STYLES,
  INVITE_STATUS_LABELS, INVITE_STATUS_STYLES,
  humanize,
} from '@/lib/constants'

/** Add a kind here (and its maps in lib/constants) for every new enum the UI shows as a badge. */
const MAPS = {
  project: { labels: PROJECT_STATUS_LABELS, styles: PROJECT_STATUS_STYLES },
  role: { labels: ROLE_LABELS, styles: ROLE_STYLES },
  invite: { labels: INVITE_STATUS_LABELS, styles: INVITE_STATUS_STYLES },
} satisfies Record<string, { labels: Record<string, string>; styles: Record<string, BadgeVariant> }>

export type BadgeKind = keyof typeof MAPS

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Which enum this value belongs to; picks the label + variant maps. */
  kind: BadgeKind
  /** Raw enum value from the API (e.g. "active"). null/undefined render a neutral "—". */
  value: string | null | undefined
}

/**
 * The Badge for every domain enum (project status, role, invite status). The word is the state, so colour is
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

export const ProjectStatusBadge = (p: Omit<StatusBadgeProps, 'kind'>) => <StatusBadge kind="project" {...p} />
export const RoleBadge = (p: Omit<StatusBadgeProps, 'kind'>) => <StatusBadge kind="role" {...p} />
export const InviteStatusBadge = (p: Omit<StatusBadgeProps, 'kind'>) => <StatusBadge kind="invite" {...p} />
