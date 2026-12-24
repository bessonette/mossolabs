import { fmtLimit, fmtUsage } from '@/lib/billing'
import { cn } from '@/lib/utils'

export interface UsageMeterProps {
  /** What is counted, for the label and the sentence. */
  noun: 'workspaces' | 'members' | 'submissions'
  used: number
  /**
   * The plan's limit: a number draws the bar, `null` is unlimited, `undefined` means there is no
   * plan to measure against (a read-only agency) and only the count shows.
   */
  limit: number | null | undefined
  className?: string
}

const LABELS = { workspaces: 'Clients', members: 'People', submissions: 'Sign-ups this month' } as const

/** "3 of 10 clients" with a bar, or "Unlimited people" with the count beside it. */
export function UsageMeter({ noun, used, limit, className }: UsageMeterProps) {
  const label = LABELS[noun]
  const limited = typeof limit === 'number'
  const share = limited ? (limit > 0 ? Math.min(1, used / limit) : 1) : 0
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">{label}</span>
        <span className="text-sm tabular-nums">
          {limited ? fmtUsage(used, limit, noun) : limit === null ? fmtLimit(null, noun) : fmtUsage(used, null, noun)}
        </span>
      </div>
      {limited ? (
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
          aria-valuetext={fmtUsage(used, limit, noun)}
          className="h-1.5 w-full overflow-hidden bg-muted"
        >
          <div className={cn('h-full', share >= 1 ? 'bg-destructive' : 'bg-foreground')} style={{ width: `${share * 100}%` }} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{limit === null ? `${fmtUsage(used, null, noun)} now` : 'No plan to count against'}</p>
      )}
    </div>
  )
}
