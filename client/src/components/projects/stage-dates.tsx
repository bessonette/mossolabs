import type { StageDates as StageDatesValue } from '@/hooks/useProjects'
import { WORK_STAGE_LABELS, WORK_STAGES } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { DayInput } from './day-input'

export interface StageDatesProps {
  value: StageDatesValue
  /** The whole set, with one stage changed (the API replaces the set). */
  onChange: (next: StageDatesValue) => void
  /** Under the inputs, e.g. that existing tasks keep their dates. */
  description?: React.ReactNode
  disabled?: boolean
  className?: string
}

/** "Copy due", "Design due", "Build due", "Review due": one date per stage, which new checklist tasks take. */
export function StageDates({ value, onChange, description, disabled, className }: StageDatesProps) {
  return (
    <fieldset className={cn('min-w-0', className)} disabled={disabled}>
      <legend className="sr-only">Stage dates</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {WORK_STAGES.map((stage) => (
          <label key={stage} className="flex min-w-0 flex-col gap-1">
            <span className="text-sm font-medium">{WORK_STAGE_LABELS[stage]} due</span>
            <DayInput value={value[stage]} onCommit={(day) => onChange({ ...value, [stage]: day })} />
          </label>
        ))}
      </div>
      {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
    </fieldset>
  )
}
