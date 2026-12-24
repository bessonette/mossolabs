import { useState } from 'react'
import { Bookmark } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

export interface SaveLookProps {
  /** Saves the look under `name`; a rejection's message (or its `name` error) shows under the field. */
  onSave: (name: string) => Promise<unknown>
  disabled?: boolean
  /** The button's words. */
  label?: string
  className?: string
}

/**
 * "Save as look": a button that opens a name field in place. Used inside other forms, so Enter in
 * the field saves the look and never submits the form around it.
 */
export function SaveLook({ onSave, disabled, label = 'Save as look', className }: SaveLookProps) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const save = () => {
    const value = name.trim()
    if (!value) return setError('Name the look.')
    setPending(true)
    setError(null)
    onSave(value).then(
      () => {
        setPending(false)
        setOpen(false)
        setName('')
      },
      (e: unknown) => {
        setPending(false)
        setError(isApiError(e) ? (e.fieldError('name') ?? e.message) : 'The look could not be saved.')
      },
    )
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" className={className} disabled={disabled} onClick={() => setOpen(true)}>
        <Bookmark />
        {label}
      </Button>
    )
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex items-center gap-2">
        <Input
          aria-label="Look name"
          placeholder="Look name"
          value={name}
          maxLength={80}
          autoFocus
          className="h-8"
          aria-invalid={!!error}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              save()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              setOpen(false)
            }
          }}
        />
        <Button type="button" size="sm" onClick={save} disabled={pending}>
          {pending ? 'Saving…' : 'Save'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
