import { Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { GoalFormat } from '@/lib/api-client/types'
import { goalAmount } from '@/lib/embed/live'
import { fmtRelative } from '@/lib/format'
import { changeCount as count, restoreText, type GoalChange } from '@/lib/goal-changes'
import { cn } from '@/lib/utils'

export type { GoalChange }

export interface GoalUpdateListProps {
  changes: readonly GoalChange[]
  format: GoalFormat
  currency: string | null
  /** Puts the numbers back to what they were before a change (the agency's list only). */
  onRestore?: (change: GoalChange) => void
  restoring?: number | null
  className?: string
}

/** Changes to a goal's total and supporters, newest first: who, when, from what to what. */
export function GoalUpdateList({ changes, format, currency, onRestore, restoring, className }: GoalUpdateListProps) {
  if (changes.length === 0) return <p className={cn('text-sm text-muted-foreground', className)}>No changes yet.</p>
  const amount = (n: number) => goalAmount(n, { format, currency })

  return (
    <ul className={cn('divide-y border', className)}>
      {changes.map((c, i) => (
        <li key={c.id ?? i} className="flex items-center gap-3 px-3 py-2.5 text-sm">
          <div className="min-w-0 flex-1">
            <p className="tabular-nums">
              {c.current_before !== c.current_after && (
                <span>
                  {amount(c.current_before)} → <span className="font-medium">{amount(c.current_after)}</span>
                </span>
              )}
              {c.current_before !== c.current_after && c.supporters_before !== c.supporters_after && <span className="text-muted-foreground"> · </span>}
              {c.supporters_before !== c.supporters_after && (
                <span>
                  Supporters {count(c.supporters_before)} → <span className="font-medium">{count(c.supporters_after)}</span>
                </span>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {c.by ?? 'Someone'} · <time dateTime={c.created_at}>{fmtRelative(c.created_at)}</time>
            </p>
          </div>
          {onRestore && c.id !== undefined && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onRestore(c)}
              disabled={restoring === c.id}
              title={restoreText(c, amount)}
            >
              <Undo2 />
              Restore
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}
