import { useId } from 'react'
import { CopyButton } from '@/components/copy-button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { includeTag } from '@/lib/builder'
import { cn } from '@/lib/utils'

export interface BlockDetailsProps {
  slug: string
  description: string
  onDescriptionChange: (value: string) => void
  descriptionError?: string
  /** The other blocks that include this one. */
  usedBy: readonly { id: number; name: string }[]
  /** Variables this block uses that only an email can set (no style defines them, no fallback). */
  expects?: readonly string[]
  className?: string
}

/** Under a block editor's toolbar: its include tag (fixed), description, which blocks include it, and the variables it expects from an email. */
export function BlockDetails({ slug, description, onDescriptionChange, descriptionError, usedBy, expects = [], className }: BlockDetailsProps) {
  const id = useId()
  return (
    <div className={cn('grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto]', className)}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>Description</Label>
        <Input
          id={id}
          value={description}
          maxLength={255}
          placeholder="Where it goes, what it is for"
          aria-invalid={!!descriptionError}
          onChange={(e) => onDescriptionChange(e.target.value)}
          className="h-8"
        />
        {descriptionError && <p className="text-sm text-destructive">{descriptionError}</p>}
      </div>
      <div className="flex flex-col gap-1 text-sm md:items-end">
        <div className="flex items-center gap-1">
          <code className="font-mono text-xs">{includeTag(slug)}</code>
          <CopyButton value={includeTag(slug)} variant="ghost" size="icon-xs" srLabel="Copy the include tag" />
        </div>
        <p className="text-muted-foreground">
          {usedBy.length ? `Included by ${usedBy.map((b) => b.name).join(', ')}` : 'No other block includes it.'}
        </p>
      </div>
      {expects.length > 0 && (
        <p className="text-sm text-muted-foreground md:col-span-2">
          Expects{' '}
          {expects.map((name, i) => (
            <span key={name}>
              {i > 0 && ', '}
              <code className="font-mono text-xs text-foreground">var(--{name})</code>
            </span>
          ))}{' '}
          from the email that includes it: set there under Details, empty in this preview. Give one a default with{' '}
          <code className="font-mono text-xs">var(--name, fallback)</code>.
        </p>
      )}
    </div>
  )
}
