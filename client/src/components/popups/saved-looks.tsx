import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { countdownStyle, lookSummary, type SavedLook } from '@/lib/looks/countdown'
import { cn } from '@/lib/utils'

export interface SavedLooksProps {
  looks: readonly SavedLook[]
  onDelete?: (look: SavedLook) => void
  className?: string
}

/**
 * A client's saved countdown looks: name, colours and what each is. They are used from a pop-up's
 * countdown (its Preset) and from a countdown's email image (Start from a look).
 */
export function SavedLooks({ looks, onDelete, className }: SavedLooksProps) {
  return (
    <ul className={cn('divide-y rounded-xl border', className)}>
      {looks.map((look) => {
        const s = countdownStyle(look.settings)
        const swatches = [s.background, s.color, s.labelColor].filter(Boolean)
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
              <p className="truncate text-xs text-muted-foreground">{lookSummary(s)}</p>
            </div>
            {onDelete && (
              <Button variant="ghost" size="icon" aria-label={`Delete ${look.name}`} onClick={() => onDelete(look)}>
                <Trash2 />
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
