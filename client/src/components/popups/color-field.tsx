import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { color as hex } from '@/lib/popups/sanitize'
import { cn } from '@/lib/utils'

export interface ColorFieldProps {
  label: string
  /** A hex colour, or '' for "inherit". */
  value: string
  onChange: (value: string) => void
  readOnly?: boolean
  /** When the label is drawn around it (Puck's FieldLabel): kept for screen readers only. */
  labelHidden?: boolean
  /** Shown when empty, e.g. "Inherit". */
  placeholder?: string
  className?: string
}

/**
 * A colour for the pop-up editor's fields: a swatch picker beside the hex value. Empty means
 * the element inherits (the panel's colour). Puck renders it as a custom field.
 */
export function ColorField({ label, value, onChange, readOnly, labelHidden, placeholder = 'Inherit', className }: ColorFieldProps) {
  const id = useId()
  const valid = hex(value)
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={labelHidden ? 'sr-only' : 'text-xs font-medium text-muted-foreground'}>
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label}: pick`}
          value={valid.length === 7 ? valid : '#000000'}
          disabled={readOnly}
          onChange={(e) => onChange(e.target.value)}
          className="size-8 shrink-0 cursor-pointer border bg-transparent p-0.5 disabled:cursor-not-allowed"
        />
        <Input
          id={id}
          value={value ?? ''}
          readOnly={readOnly}
          placeholder={placeholder}
          spellCheck={false}
          aria-invalid={value !== '' && !valid}
          onChange={(e) => onChange(e.target.value.trim())}
          className="h-8 font-mono text-xs"
        />
      </div>
    </div>
  )
}
