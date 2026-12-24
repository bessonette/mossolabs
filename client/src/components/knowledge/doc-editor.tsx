import { useEffect, useId, useState } from 'react'
import { Eye, PenLine } from 'lucide-react'
import { ErrorAlert, Spinner } from '@/components/query-state'
import { Segmented } from '@/components/segmented'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useSaveShortcut } from '@/hooks/useEditorGuards'
import { isApiError } from '@/lib/api'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import { MarkdownView } from './markdown-view'

/** Doc::MAX_BODY and the title's `max:200`. */
export const DOC_BODY_MAX = 100_000
export const DOC_TITLE_MAX = 200

export interface DocDraft {
  title: string
  body: string
}

export interface DocEditorProps {
  /** What is saved now; the editor starts from it. */
  doc: DocDraft
  onSave: (draft: DocDraft) => void
  onCancel: () => void
  /** Told whenever the draft starts or stops differing from `doc` (to hold navigation). */
  onDirtyChange?: (dirty: boolean) => void
  isSaving?: boolean
  error?: unknown
  /** Start on the preview (Write by default). */
  defaultMode?: Mode
  className?: string
}

type Mode = 'write' | 'preview'
const MODES = [
  { value: 'write', label: 'Write', icon: PenLine },
  { value: 'preview', label: 'Preview', icon: Eye },
] as const

/**
 * A doc's title and Markdown, with a preview exactly as it will read. Ctrl+S (Cmd+S) saves.
 * Shows the API's field errors under their fields.
 */
export function DocEditor({ doc, onSave, onCancel, onDirtyChange, isSaving, error, defaultMode = 'write', className }: DocEditorProps) {
  const [title, setTitle] = useState(doc.title)
  const [body, setBody] = useState(doc.body)
  const [mode, setMode] = useState<Mode>(defaultMode)
  const ids = useId()
  const dirty = title !== doc.title || body !== doc.body
  const canSave = title.trim() !== '' && !isSaving

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange])

  const save = () => {
    if (canSave) onSave({ title: title.trim(), body })
  }
  useSaveShortcut(save)

  const field = (name: string) => (isApiError(error) ? error.fieldError(name) : undefined)
  const titleError = field('title')
  const bodyError = field('body')
  const nearLimit = body.length > DOC_BODY_MAX * 0.9

  return (
    <form
      className={cn('flex flex-col gap-4', className)}
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${ids}-title`}>Title</Label>
        <Input
          id={`${ids}-title`}
          value={title}
          maxLength={DOC_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={!!titleError || undefined}
          aria-describedby={titleError ? `${ids}-title-error` : undefined}
        />
        {titleError && (
          <p id={`${ids}-title-error`} className="text-sm text-destructive">
            {titleError}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-end justify-between gap-3">
          <Label htmlFor={`${ids}-body`} className={cn(mode === 'preview' && 'sr-only')}>
            Body
          </Label>
          {mode === 'preview' && <span className="text-sm font-medium">Preview</span>}
          <Segmented label="Editor view" value={mode} onChange={setMode} options={MODES} />
        </div>
        {mode === 'write' ? (
          <Textarea
            id={`${ids}-body`}
            value={body}
            maxLength={DOC_BODY_MAX}
            onChange={(e) => setBody(e.target.value)}
            rows={22}
            spellCheck
            placeholder={'## Tone\n\nWarm and plain. No exclamation marks.\n\n- Sentence case in subject lines\n- [Brand guide](https://…)'}
            className="min-h-80 font-mono text-sm leading-relaxed md:text-sm"
            aria-invalid={!!bodyError || undefined}
            aria-describedby={`${ids}-body-help${bodyError ? ` ${ids}-body-error` : ''}`}
          />
        ) : (
          <div className="min-h-80 border px-4 py-3">
            {body.trim() ? <MarkdownView>{body}</MarkdownView> : <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>}
          </div>
        )}
        {bodyError && (
          <p id={`${ids}-body-error`} className="text-sm text-destructive">
            {bodyError}
          </p>
        )}
        <p id={`${ids}-body-help`} className="text-xs text-muted-foreground">
          Markdown: <code className="font-mono">## heading</code>, <code className="font-mono">**bold**</code>,{' '}
          <code className="font-mono">- list</code>, <code className="font-mono">[link](https://…)</code>, tables. HTML shows as text.
          {nearLimit && (
            <span className="ml-1 text-foreground">
              {fmtNum(body.length)} of {fmtNum(DOC_BODY_MAX)} characters.
            </span>
          )}
        </p>
      </div>

      {!!error && !titleError && !bodyError && <ErrorAlert compact error={error} />}

      <div className="flex gap-2">
        <Button type="submit" disabled={!canSave}>
          {isSaving && <Spinner />}
          Save doc
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isSaving}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
