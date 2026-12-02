import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: React.ComponentType<{ className?: string }>
}

export interface SegmentedProps<T extends string> {
  /** Names the group for assistive tech, e.g. "Preview width". */
  label: string
  value: T
  onChange: (value: T) => void
  options: readonly SegmentedOption<T>[]
  size?: 'sm' | 'default'
  className?: string
}

/**
 * A row of toggle buttons where exactly one is on: preview widths, an editor's panes. The pressed
 * one is ink on paper, like the agency tabs; the rest are quiet.
 */
export function Segmented<T extends string>({ label, value, onChange, options, size = 'sm', className }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex shrink-0 border', className)}>
      {options.map((o) => {
        const on = o.value === value
        const Icon = o.icon
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 text-sm whitespace-nowrap transition-colors not-first:border-l',
              'focus-visible:relative focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
              size === 'sm' ? 'h-7' : 'h-9 px-3',
              on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            {Icon && <Icon className="size-3.5" aria-hidden />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
