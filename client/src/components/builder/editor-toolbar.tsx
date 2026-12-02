import { Check, Save } from 'lucide-react'
import { Spinner } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type SaveStatus = 'saved' | 'dirty' | 'saving'

const STATUS_LABELS: Record<SaveStatus, string> = {
  saved: 'Saved',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
}

export interface EditorToolbarProps {
  /** A link back to the list, e.g. "← Templates". */
  back: React.ReactNode
  name: string
  onNameChange: (name: string) => void
  /** The name field's accessible label, e.g. "Template name". */
  nameLabel: string
  /** The server's 422 for the name. */
  nameError?: string
  status: SaveStatus
  onSave: () => void
  /** Next to the name: a "Details" toggle, the overlay select. */
  controls?: React.ReactNode
  /** Before Save: insert block, export. */
  actions?: React.ReactNode
  className?: string
}

/**
 * The top row of an editor: back, the record's name (edited in place), its controls, whether it
 * is saved, and Save: the screen's one brand button (also Ctrl+S / Cmd+S).
 */
export function EditorToolbar({
  back,
  name,
  onNameChange,
  nameLabel,
  nameError,
  status,
  onSave,
  controls,
  actions,
  className,
}: EditorToolbarProps) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2', className)}>
      <div className="shrink-0 text-sm text-muted-foreground">{back}</div>
      <Input
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        aria-label={nameLabel}
        aria-invalid={!!nameError}
        title={nameError}
        maxLength={120}
        className="h-8 w-56 border-transparent font-medium shadow-none hover:border-input md:text-base dark:bg-transparent"
      />
      {controls}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <span
          aria-live="polite"
          className={cn('flex items-center gap-1.5 text-sm whitespace-nowrap', status === 'dirty' ? 'text-foreground' : 'text-muted-foreground')}
        >
          {status === 'saving' ? <Spinner className="size-3.5" /> : status === 'saved' ? <Check className="size-3.5" aria-hidden /> : <span aria-hidden className="size-1.5 bg-brand" />}
          {STATUS_LABELS[status]}
        </span>
        {actions}
        <Button variant="brand" size="sm" onClick={onSave} disabled={status !== 'dirty'} title="Save (Ctrl+S)">
          <Save />
          Save
        </Button>
      </div>
    </div>
  )
}
