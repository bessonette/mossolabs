import { Code2, LayoutTemplate, Redo2, Undo2 } from 'lucide-react'
import { Segmented } from '@/components/segmented'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type SourceView = 'code' | 'build'

const VIEWS = [
  { value: 'code', label: 'Code', icon: Code2 },
  { value: 'build', label: 'Build', icon: LayoutTemplate },
] as const

export interface SourcePaneProps {
  view: SourceView
  onViewChange: (view: SourceView) => void
  /**
   * The code editor; rendered only while it shows (kept mounted, it would re-read the whole
   * document on every Build keystroke). The undo history lives with the source, not in it.
   */
  code: React.ReactNode
  /** The Build view; rendered only while it shows. */
  build: React.ReactNode
  canUndo?: boolean
  canRedo?: boolean
  onUndo?: () => void
  onRedo?: () => void
  className?: string
}

/** An editor's left pane: Code | Build over the same MJML, with undo and redo for Build. */
export function SourcePane({ view, onViewChange, code, build, canUndo, canRedo, onUndo, onRedo, className }: SourcePaneProps) {
  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <Segmented label="Editor view" value={view} onChange={onViewChange} options={VIEWS} />
        {view === 'build' && (
          <div className="ml-auto flex items-center gap-0.5">
            <Button variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={onUndo}>
              <Undo2 />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (Shift+Ctrl+Z)" disabled={!canRedo} onClick={onRedo}>
              <Redo2 />
            </Button>
          </div>
        )}
      </div>
      {view === 'code' && <div className="min-h-0 flex-1">{code}</div>}
      {view === 'build' && <div className="min-h-0 flex-1">{build}</div>}
    </div>
  )
}
