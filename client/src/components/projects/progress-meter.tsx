import type { ProjectProgress } from '@/hooks/useProjects'
import { progressParts } from '@/lib/projects'
import { cn } from '@/lib/utils'

export interface ProgressMeterProps {
  progress: ProjectProgress
  /** `lg` on the project page (deliverables as the headline); `sm` in a list row. */
  size?: 'lg' | 'sm'
  className?: string
}

/**
 * A project's two numbers, side by side and never mixed: deliverables signed off (the headline)
 * and tasks done (secondary). Finishing every task moves only the second.
 */
export function ProgressMeter({ progress, size = 'lg', className }: ProgressMeterProps) {
  const { deliverables, tasks } = progressParts(progress)
  return (
    <div className={cn('grid gap-x-8 gap-y-3', size === 'lg' ? 'sm:grid-cols-[3fr_2fr]' : 'grid-cols-2 gap-x-4', className)}>
      <Meter label="Deliverables signed off" short="signed off" done={deliverables.done} total={deliverables.total} percent={deliverables.percent} size={size} headline />
      <Meter label="Tasks done" short="tasks" done={tasks.done} total={tasks.total} percent={tasks.percent} size={size} />
    </div>
  )
}

function Meter({
  label,
  short,
  done,
  total,
  percent,
  size,
  headline,
}: {
  label: string
  /** The words after the count in a list row: "1 of 4 signed off". */
  short: string
  done: number
  total: number
  percent: number
  size: 'lg' | 'sm'
  headline?: boolean
}) {
  const lg = size === 'lg'
  return (
    <div className="min-w-0">
      {lg ? (
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">{label}</span>
          <span className={cn('tabular-nums', headline ? 'font-serif text-3xl leading-none' : 'text-lg text-muted-foreground')}>
            {done}
            <span className="text-muted-foreground"> of {total}</span>
          </span>
        </div>
      ) : (
        <div className={cn('truncate text-xs tabular-nums', headline ? 'font-medium' : 'text-muted-foreground')} aria-hidden>
          {done} of {total} <span className="font-normal text-muted-foreground">{short}</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${total}`}
        className={cn('mt-1.5 w-full overflow-hidden bg-muted', lg ? (headline ? 'h-2.5' : 'h-1.5') : 'h-1')}
      >
        <div className={cn('h-full transition-[width]', headline ? 'bg-foreground' : 'bg-muted-foreground/60')} style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
