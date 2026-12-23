import { ExternalLink } from 'lucide-react'
import { NativeSelect } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'

export interface LivePickerProps {
  /** "Countdown" or "Goal": the label, and the words of the empty choice. */
  label: string
  value: number | null | undefined
  onChange: (value: number | null) => void
  /** The workspace's countdowns or goals. */
  options: readonly { id: number; name: string }[]
  /** Where they are managed (opens in a new tab, so the pop-up stays open). */
  manageHref?: string
  readOnly?: boolean
  className?: string
}

/** Picks one of the workspace's countdowns or goals for a pop-up element (the editor's settings). */
export function LivePicker({ label, value, onChange, options, manageHref, readOnly, className }: LivePickerProps) {
  const missing = value != null && !options.some((o) => o.id === value)
  const noun = label.toLowerCase()
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <NativeSelect
        aria-label={label}
        value={value == null ? '' : String(value)}
        disabled={readOnly}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        options={[
          { value: '', label: `Choose a ${noun}` },
          ...(missing ? [{ value: String(value), label: `Deleted ${noun}` }] : []),
          ...options.map((o) => ({ value: String(o.id), label: o.name })),
        ]}
      />
      {options.length === 0 && <p className="text-xs text-muted-foreground">This client has no {noun}s yet.</p>}
      {manageHref && (
        <a href={manageHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs underline-offset-4 hover:underline">
          {options.length === 0 ? `Make a ${noun}` : `Manage ${noun}s`}
          <ExternalLink className="size-3" aria-hidden />
        </a>
      )}
    </div>
  )
}
