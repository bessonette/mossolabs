import { useState } from 'react'
import { Braces, Plus, Settings2, X } from 'lucide-react'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { PreviewDatum } from '@/lib/mjml'
import { cn } from '@/lib/utils'

export const MAX_PREVIEW_DATA = 50

export interface SampleDataProps {
  /** The workspace's `preview_data`. */
  data: readonly PreviewDatum[]
  /** The preview shows the values in place of the tags. */
  on: boolean
  onToggle: (on: boolean) => void
  /** Save the whole list; resolve when it is saved (the dialog then closes). */
  onSave: (data: PreviewDatum[]) => Promise<unknown>
  /** ESP tags found in the email: the ones without a value yet are offered. */
  detected?: readonly string[]
  isPending?: boolean
  error?: unknown
  /** Open the dialog from the start (stories). */
  defaultOpen?: boolean
  className?: string
}

/**
 * Sample values for the ESP's tags, on the preview's toolbar: a switch (the preview shows
 * "Ada" where the email says `{{ first_name }}`) and the dialog that edits the list. The list
 * belongs to the workspace, one client and so one ESP. Previews only: the saved MJML and every
 * export keep the tags.
 */
export function SampleData({ data, on, onToggle, onSave, detected = [], isPending, error, defaultOpen = false, className }: SampleDataProps) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className={cn('inline-flex shrink-0 border', className)}>
      <button
        type="button"
        aria-pressed={on && data.length > 0}
        disabled={data.length === 0}
        title={data.length ? 'Show sample values in place of the ESP’s tags' : 'No sample data yet'}
        onClick={() => onToggle(!on)}
        className={cn(
          'inline-flex h-7 items-center gap-1.5 px-2.5 text-sm whitespace-nowrap transition-colors disabled:opacity-60',
          'focus-visible:relative focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
          on && data.length > 0 ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
        )}
      >
        <Braces className="size-3.5" aria-hidden />
        Sample data
      </button>
      <button
        type="button"
        aria-label="Edit sample data"
        title="Edit sample data"
        onClick={() => setOpen(true)}
        className="inline-flex h-7 items-center border-l px-2 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:relative focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Settings2 className="size-3.5" aria-hidden />
      </button>
      {open && (
        <SampleDataDialog
          data={data}
          detected={detected}
          isPending={isPending}
          error={error}
          onClose={() => setOpen(false)}
          onSave={async (next) => {
            await onSave(next)
            if (next.length && !data.length) onToggle(true)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

function SampleDataDialog({
  data,
  detected,
  isPending,
  error,
  onClose,
  onSave,
}: Pick<SampleDataProps, 'data' | 'isPending' | 'error'> & { detected: readonly string[]; onClose: () => void; onSave: (data: PreviewDatum[]) => Promise<void> }) {
  const [rows, setRows] = useState<PreviewDatum[]>(() => data.map((d) => ({ ...d })))
  const set = (index: number, patch: Partial<PreviewDatum>) => setRows((r) => r.map((d, i) => (i === index ? { ...d, ...patch } : d)))
  const known = new Set(rows.map((r) => r.tag.replace(/\s+/g, '')))
  const offered = detected.filter((t) => !known.has(t.replace(/\s+/g, '')))
  const full = rows.length >= MAX_PREVIEW_DATA
  const twin = (i: number) => rows[i].tag.trim() !== '' && rows.findIndex((r) => r.tag.trim() === rows[i].tag.trim()) !== i
  const valid = rows.every((_, i) => !twin(i))

  return (
    <Dialog open onOpenChange={(o) => !o && !isPending && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Sample data</DialogTitle>
          <DialogDescription>
            What the preview shows in place of the ESP’s tags. For this client’s previews only: the email itself keeps its tags.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) void onSave(rows.map((r) => ({ tag: r.tag.trim(), value: r.value })).filter((r) => r.tag)).catch(() => undefined)
          }}
        >
          {rows.length > 0 && (
            <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto">
              {rows.map((row, i) => (
                <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-x-2">
                  <Input
                    aria-label={`Tag ${i + 1}`}
                    aria-invalid={twin(i)}
                    value={row.tag}
                    maxLength={120}
                    placeholder="{{ first_name }}"
                    spellCheck={false}
                    autoCapitalize="off"
                    onChange={(e) => set(i, { tag: e.target.value })}
                    className="h-8 font-mono text-xs"
                  />
                  <Input
                    aria-label={row.tag ? `Sample for ${row.tag}` : `Sample ${i + 1}`}
                    value={row.value}
                    maxLength={500}
                    placeholder="Ada"
                    onChange={(e) => set(i, { value: e.target.value })}
                    className="h-8"
                  />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${row.tag || `tag ${i + 1}`}`} onClick={() => setRows((r) => r.filter((_, n) => n !== i))}>
                    <X />
                  </Button>
                  {twin(i) && <p className="col-span-3 text-xs text-destructive">This tag is already in the list.</p>}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" variant="outline" size="xs" disabled={full} onClick={() => setRows((r) => [...r, { tag: '', value: '' }])}>
              <Plus />
              Add tag
            </Button>
            {offered.length > 0 && <span className="text-sm text-muted-foreground">In this email:</span>}
            {offered.slice(0, 8).map((tag) => (
              <Button key={tag} type="button" variant="outline" size="xs" disabled={full} className="font-mono" onClick={() => setRows((r) => [...r, { tag, value: '' }])}>
                {tag}
              </Button>
            ))}
          </div>
          {error != null && <ErrorAlert error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || !valid}>
              Save sample data
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
