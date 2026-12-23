import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** A full year from 1900 on: a native date input reports "0002-…" while the year is being typed. */
const COMPLETE = /^(19|20)\d\d-\d\d-\d\d$/

export interface DayInputProps extends Omit<React.ComponentProps<typeof Input>, 'type' | 'value' | 'onChange' | 'defaultValue' | 'size'> {
  /** "YYYY-MM-DD", or null for no date. */
  value: string | null
  /** Called once the date is complete (or cleared), not on every keystroke of the year. */
  onCommit: (day: string | null) => void
  size?: 'sm' | 'default'
}

/** A calendar day that saves itself: a native date input that only reports whole dates. */
export function DayInput({ value, onCommit, size = 'default', className, onBlur, ...props }: DayInputProps) {
  const [draft, setDraft] = useState(value ?? '')
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    // A new value from the server (or a rollback): show it.
    setSeen(value)
    setDraft(value ?? '')
  }
  const commit = (day: string) => {
    const next = day === '' ? null : day
    if (next !== value && (next === null || COMPLETE.test(next))) onCommit(next)
  }
  return (
    <Input
      type="date"
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value)
        commit(e.target.value)
      }}
      onBlur={(e) => {
        if (draft !== '' && !COMPLETE.test(draft)) setDraft(value ?? '')
        onBlur?.(e)
      }}
      className={cn(size === 'sm' ? 'h-8 w-36 px-2 text-sm md:text-sm' : 'w-full', className)}
      {...props}
    />
  )
}
