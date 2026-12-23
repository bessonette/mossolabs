import { useState } from 'react'
import { ChevronRight, Pencil } from 'lucide-react'
import { Spinner } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

/** ProjectRules::MAX_BRIEF. */
export const BRIEF_MAX = 100_000

export interface BriefSectionProps {
  brief: string | null
  /** Save the edited brief (null when emptied). */
  onSave: (brief: string | null) => void
  isSaving?: boolean
  /** Open at first (closed by default: the deliverables come first). */
  defaultOpen?: boolean
  disabled?: boolean
  className?: string
}

/**
 * The brief as it was pasted, in a section that opens and closes. Plain text with its line breaks
 * and spacing kept; never parsed as HTML.
 */
export function BriefSection({ brief, onSave, isSaving, defaultOpen, disabled, className }: BriefSectionProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(brief ?? '')
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <details className={cn('group border', className)} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-base font-semibold select-none [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
        Brief
        {!brief && <span className="text-sm font-normal text-muted-foreground">None yet</span>}
      </summary>
      <div className="border-t px-4 py-3">
        {editing ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              onSave(draft.trim() ? draft : null)
              setEditing(false)
            }}
          >
            <Textarea
              aria-label="Brief"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={BRIEF_MAX}
              rows={12}
              className="max-h-[60vh] font-mono text-sm md:text-sm"
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={isSaving}>
                {isSaving && <Spinner />}
                Save brief
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <>
            {brief ? (
              <p className="max-h-[32rem] overflow-auto text-sm whitespace-pre-wrap">{brief}</p>
            ) : (
              <p className="text-sm text-muted-foreground">Paste the client's brief here to keep it with the work.</p>
            )}
            <Button
              size="sm"
              variant="outline"
              className="mt-3"
              disabled={disabled}
              onClick={() => {
                setDraft(brief ?? '')
                setEditing(true)
              }}
            >
              <Pencil />
              Edit brief
            </Button>
          </>
        )}
      </div>
    </details>
  )
}
