import { StatusBadge } from '@/components/status-badge'
import type { DeliverableFlag } from '@/hooks/useProjects'
import { DELIVERABLE_FLAG_HINTS, DELIVERABLE_FLAGS } from '@/lib/constants'
import { cn } from '@/lib/utils'

export interface DeliverableFlagsProps {
  flags: readonly DeliverableFlag[]
  /** `callout`: each flag with what it asks for (a deliverable's card); `badges`: the flags alone (a list row). */
  variant?: 'callout' | 'badges'
  className?: string
}

/** Where a deliverable's tasks and its status disagree, or its date has passed: the server's flags. */
export function DeliverableFlags({ flags, variant = 'callout', className }: DeliverableFlagsProps) {
  if (!flags.length) return null
  const ordered = DELIVERABLE_FLAGS.filter((f) => flags.includes(f))
  if (variant === 'badges') {
    return (
      <ul aria-label="Flags" className={cn('flex flex-wrap gap-1', className)}>
        {ordered.map((f) => (
          <li key={f}>
            <StatusBadge kind="flag" value={f} />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul aria-label="Flags" className={cn('flex flex-col gap-1.5 border-l-2 border-foreground bg-muted/60 px-3 py-2', className)}>
      {ordered.map((f) => (
        <li key={f} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <StatusBadge kind="flag" value={f} />
          <span>{DELIVERABLE_FLAG_HINTS[f]}</span>
        </li>
      ))}
    </ul>
  )
}
