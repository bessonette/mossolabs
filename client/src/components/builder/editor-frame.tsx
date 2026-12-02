import { cn } from '@/lib/utils'

export interface EditorFrameProps {
  /** <EditorToolbar>. */
  toolbar: React.ReactNode
  /** An optional row under the toolbar (a template's subject and preheader). */
  details?: React.ReactNode
  /** The left pane: the code editor (or a style's settings). */
  code: React.ReactNode
  /** Under the code, e.g. <IssuesPanel>. */
  below?: React.ReactNode
  /** The right pane: <EmailPreview>. */
  preview: React.ReactNode
  className?: string
}

/**
 * An editor's page: toolbar on top, code left, preview right, each half the width. It fills the
 * height it is given (the editor routes give it the viewport under the top bar); on narrow
 * screens the panes stack, each with a fixed height.
 */
export function EditorFrame({ toolbar, details, code, below, preview, className }: EditorFrameProps) {
  return (
    <div className={cn('flex min-h-0 flex-col bg-background lg:h-full', className)}>
      {toolbar}
      {details && <div className="border-b px-3 py-2">{details}</div>}
      <div className="grid min-h-0 flex-1 lg:grid-cols-2">
        <div className="flex h-[70svh] min-h-0 min-w-0 flex-col lg:h-auto">
          <div className="min-h-0 flex-1">{code}</div>
          {below}
        </div>
        <div className="h-[85svh] min-h-0 min-w-0 border-t lg:h-auto lg:border-t-0 lg:border-l">{preview}</div>
      </div>
    </div>
  )
}
