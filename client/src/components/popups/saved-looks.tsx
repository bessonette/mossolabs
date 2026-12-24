import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { countdownStyle, lookSummary, type SavedLook } from '@/lib/looks/countdown'
import { goalLookOf, goalLookSummary, type GoalSavedLook } from '@/lib/looks/goal'
import { cn } from '@/lib/utils'

export type SavedLooksProps =
  | { kind?: 'countdown'; looks: readonly SavedLook[]; onDelete?: (look: SavedLook) => void; className?: string }
  | { kind: 'goal'; looks: readonly GoalSavedLook[]; onDelete?: (look: GoalSavedLook) => void; className?: string }

/** A look's colours and its one line. */
function describe(kind: 'countdown' | 'goal', settings: Record<string, unknown>): { swatches: string[]; summary: string } {
  if (kind === 'goal') {
    const g = goalLookOf(settings as Record<string, unknown>)
    return { swatches: [g.barColor, g.trackColor, g.color].filter(Boolean), summary: goalLookSummary(g) }
  }
  const s = countdownStyle(settings)
  return { swatches: [s.background, s.color, s.labelColor].filter(Boolean), summary: lookSummary(s) }
}

/**
 * A client's saved countdown or goal looks: name, colours and what each is. They are used from a
 * pop-up's element (its Preset or Saved look) and from the email image's dialog (Start from a look).
 */
export function SavedLooks({ kind = 'countdown', looks, onDelete, className }: SavedLooksProps) {
  return (
    <ul className={cn('divide-y rounded-xl border', className)}>
      {looks.map((look) => {
        const { swatches, summary } = describe(kind, look.settings as Record<string, unknown>)
        return (
          <li key={look.id} className="flex items-center gap-3 px-4 py-3">
            <span className="flex shrink-0" aria-hidden>
              {swatches.length ? (
                swatches.map((c, i) => <span key={i} className="-ml-1 size-5 border first:ml-0" style={{ background: c }} />)
              ) : (
                <span className="size-5 border border-dashed" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{look.name}</p>
              <p className="truncate text-xs text-muted-foreground">{summary}</p>
            </div>
            {onDelete && (
              <Button variant="ghost" size="icon" aria-label={`Delete ${look.name}`} onClick={() => (onDelete as (l: typeof look) => void)(look)}>
                <Trash2 />
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
