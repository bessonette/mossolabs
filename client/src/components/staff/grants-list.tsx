import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import type { Grant } from '@/lib/api-client/types'
import { fmtLimit, grantState } from '@/lib/billing'
import { PLAN_LABELS, humanize, type Plan } from '@/lib/constants'
import { fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface GrantsListProps {
  /** Newest first, as the API lists them. */
  grants: readonly Grant[]
  /** Revoke an active grant (the caller confirms first). */
  onRevoke?: (grant: Grant) => void
  className?: string
}

const planLabel = (plan: string | null) => (plan ? `${PLAN_LABELS[plan as Plan] ?? humanize(plan)} plan` : 'Limits only')

/** What a grant raised: "40 workspaces, 30 people", or null. */
const limitsText = (limits: Grant['limits']) => {
  const parts = [
    limits?.workspaces !== undefined && fmtLimit(limits.workspaces, 'workspaces'),
    limits?.members !== undefined && fmtLimit(limits.members, 'members'),
    limits?.views !== undefined && fmtLimit(limits.views, 'views'),
    limits?.submissions !== undefined && fmtLimit(limits.submissions, 'submissions'),
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

/**
 * An agency's staff grants, newest first: what each gave (a plan, raised limits), why (the note),
 * until when, who granted it, and whether it still applies. Active ones can be revoked.
 */
export function GrantsList({ grants, onRevoke, className }: GrantsListProps) {
  return (
    <ul className={cn('flex flex-col divide-y border', className)}>
      {grants.map((g) => {
        const state = grantState(g)
        const limits = limitsText(g.limits)
        return (
          <li key={g.id} className={cn('flex flex-wrap items-start justify-between gap-3 p-4', state !== 'active' && 'text-muted-foreground')}>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">{planLabel(g.plan)}</span>
                <StatusBadge kind="grant" value={state} />
              </div>
              {limits && <p className="text-sm">Raises limits to {limits.toLowerCase()}.</p>}
              <p className="text-sm">{g.note}</p>
              <p className="text-xs text-muted-foreground">
                {state === 'revoked'
                  ? `Revoked ${fmtDate(g.revoked_at)}`
                  : g.ends_at
                    ? `${state === 'ended' ? 'Ended' : 'Ends'} ${fmtDate(g.ends_at)}`
                    : 'Until revoked'}
                {' · '}
                Granted {fmtDate(g.created_at)}
                {g.granted_by && ` by ${g.granted_by.name}`}
              </p>
            </div>
            {state === 'active' && onRevoke && (
              <Button variant="outline" size="sm" onClick={() => onRevoke(g)}>
                Revoke
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
