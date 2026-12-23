import { useId } from 'react'
import { ListPlus, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { DELIVERABLE_KIND_LABELS, DELIVERABLE_KINDS, toOptions, type DeliverableKind } from '@/lib/constants'
import { plural } from '@/lib/format'
import { DELIVERABLE_NAME_MAX, MAX_DELIVERABLES, parseDeliverables, toDrafts, type DeliverableDraft } from '@/lib/projects'
import { cn } from '@/lib/utils'

export interface DeliverableQuickEntryProps {
  /** What is typed in the quick-entry box, not yet added to the list. */
  text: string
  onTextChange: (text: string) => void
  rows: readonly DeliverableDraft[]
  onRowsChange: (rows: DeliverableDraft[]) => void
  /** An error about the list (e.g. the server's 422 on a row). */
  error?: string
  className?: string
}

/**
 * Deliverables typed fast: one per line in a box ("3x email", "Donation form"), added as rows to
 * check before saving: name, kind and due date, or remove.
 */
export function DeliverableQuickEntry({ text, onTextChange, rows, onRowsChange, error, className }: DeliverableQuickEntryProps) {
  const boxId = useId()
  const parsed = parseDeliverables(text)
  const room = MAX_DELIVERABLES - rows.length
  const addParsed = () => {
    onRowsChange([...rows, ...toDrafts(parsed.slice(0, Math.max(room, 0)))])
    onTextChange('')
  }
  const change = (key: string, patch: Partial<DeliverableDraft>) => onRowsChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-col gap-2">
        <label htmlFor={boxId} className="text-sm font-medium">
          Quick entry
        </label>
        <Textarea
          id={boxId}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && parsed.length) {
              e.preventDefault()
              addParsed()
            }
          }}
          rows={4}
          placeholder={'3x email\nDonation form\nSupporter survey'}
          className="font-mono text-sm md:text-sm"
          aria-describedby={`${boxId}-help`}
        />
        <p id={`${boxId}-help`} className="text-sm text-muted-foreground">
          One per line. “3x email” or “3 emails” makes Email 1, 2 and 3. A word sets the kind: email, page, form or survey, graphic or banner.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="sm" disabled={!parsed.length || room <= 0} onClick={addParsed}>
            <ListPlus />
            {parsed.length ? `Add ${plural(Math.min(parsed.length, Math.max(room, 0)), 'deliverable')}` : 'Add to the list'}
          </Button>
          {room <= 0 && <span className="text-sm text-muted-foreground">A project holds {MAX_DELIVERABLES} deliverables at most.</span>}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium">{rows.length ? plural(rows.length, 'deliverable') : 'No deliverables yet'}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={room <= 0}
            onClick={() => onRowsChange([...rows, ...toDrafts([{ name: '', kind: 'other' }])])}
          >
            <Plus />
            Add a row
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {rows.length > 0 && (
          <ol aria-label="Deliverables" className="divide-y border">
            {rows.map((row, i) => (
              <li key={row.key} className="grid grid-cols-[1fr_auto] items-center gap-2 p-2 sm:grid-cols-[1fr_9.5rem_9.5rem_auto]">
                <Input
                  aria-label={`Name of deliverable ${i + 1}`}
                  value={row.name}
                  maxLength={DELIVERABLE_NAME_MAX}
                  onChange={(e) => change(row.key, { name: e.target.value })}
                  placeholder="Name"
                  aria-invalid={!row.name.trim() || undefined}
                  className="h-8 md:text-sm"
                />
                <NativeSelect
                  size="sm"
                  className="col-start-1 sm:col-start-auto"
                  aria-label={`Kind of deliverable ${i + 1}`}
                  options={toOptions(DELIVERABLE_KINDS, DELIVERABLE_KIND_LABELS)}
                  value={row.kind}
                  onChange={(e) => change(row.key, { kind: e.target.value as DeliverableKind })}
                />
                <Input
                  type="date"
                  aria-label={`Due date of deliverable ${i + 1}`}
                  value={row.due_on}
                  onChange={(e) => change(row.key, { due_on: e.target.value })}
                  className="col-start-1 h-8 px-2 sm:col-start-auto md:text-sm"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="row-start-1 col-start-2 sm:row-start-auto sm:col-start-auto"
                  aria-label={`Remove ${row.name.trim() || `deliverable ${i + 1}`}`}
                  onClick={() => onRowsChange(rows.filter((r) => r.key !== row.key))}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
