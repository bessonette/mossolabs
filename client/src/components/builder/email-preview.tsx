import { useState } from 'react'
import { Code2, Monitor, Smartphone } from 'lucide-react'
import { CodeEditor } from '@/components/builder/code-editor'
import { PageLoader, Spinner } from '@/components/query-state'
import { Segmented } from '@/components/segmented'
import { withBaseTarget } from '@/lib/builder'
import { cn } from '@/lib/utils'

export type PreviewView = 'desktop' | 'mobile' | 'html'

const VIEWS = [
  { value: 'desktop', label: 'Desktop', icon: Monitor },
  { value: 'mobile', label: 'Mobile', icon: Smartphone },
  { value: 'html', label: 'HTML', icon: Code2 },
] as const

export interface EmailPreviewProps {
  /** The compiled email. '' until the first render is ready. */
  html: string
  /** A newer render is on its way (the current one stays up meanwhile). */
  compiling?: boolean
  /** Extra controls on the preview's toolbar (e.g. "Preview with" select). */
  actions?: React.ReactNode
  defaultView?: PreviewView
  className?: string
}

/**
 * The rendered email at desktop or phone width (375px), or its HTML source, read-only.
 *
 * SECURITY: the HTML is untrusted (any workspace member writes the MJML), so it is shown only in
 * an iframe with `sandbox=""`: no scripts, no same-origin access to the app (its token, its API),
 * no forms, no popups, no top navigation. Never add `allow-scripts` or `allow-same-origin`, and
 * never render this HTML with dangerouslySetInnerHTML.
 */
export function EmailPreview({ html, compiling, actions, defaultView = 'desktop', className }: EmailPreviewProps) {
  const [view, setView] = useState<PreviewView>(defaultView)
  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      <div className="flex h-11 shrink-0 items-center gap-3 border-b px-3">
        <Segmented label="Preview" value={view} onChange={setView} options={VIEWS} />
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          {compiling && (
            <>
              <Spinner className="size-3.5" />
              Rendering…
            </>
          )}
        </span>
        <div className="ml-auto flex min-w-0 items-center gap-2">{actions}</div>
      </div>
      <div className="min-h-0 flex-1 bg-muted">
        {!html ? (
          <PageLoader label="Rendering…" className="h-full" />
        ) : view === 'html' ? (
          <CodeEditor value={html} language="html" label="Compiled HTML" readOnly />
        ) : (
          <div className="flex h-full justify-center">
            <iframe
              // See the SECURITY note above: an empty sandbox, on purpose.
              sandbox=""
              title="Email preview"
              srcDoc={withBaseTarget(html)}
              className={cn('h-full border-0 bg-white', view === 'mobile' ? 'w-[375px] border-x' : 'w-full')}
            />
          </div>
        )}
      </div>
    </div>
  )
}
