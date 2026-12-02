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
  className?: string
}

/** Under a block editor's toolbar: its include tag (fixed), description, and which blocks include it. */
export function BlockDetails({ slug, description, onDescriptionChange, descriptionError, usedBy, className }: BlockDetailsProps) {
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
    </div>
  )
}
