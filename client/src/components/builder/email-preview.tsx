import { useEffect, useMemo, useRef, useState } from 'react'
import { Code2, ImageOff, ListChecks, Monitor, Moon, Smartphone } from 'lucide-react'
import { CodeEditor } from '@/components/builder/code-editor'
import { PageLoader, Spinner } from '@/components/query-state'
import { Segmented } from '@/components/segmented'
import { frameSandbox, pickedPath, previewDocument, withDarkPreview, withImagesOff, withoutBuildMarks } from '@/lib/builder'
import { cn } from '@/lib/utils'

export type PreviewView = 'desktop' | 'mobile' | 'html' | 'qa'

const VIEWS = [
  { value: 'desktop', label: 'Desktop', icon: Monitor },
  { value: 'mobile', label: 'Mobile', icon: Smartphone },
  { value: 'html', label: 'HTML', icon: Code2 },
] as const
const QA_VIEW = { value: 'qa', label: 'QA', icon: ListChecks } as const

export interface EmailPreviewProps {
  /** The compiled email. '' until the first render is ready. */
  html: string
  /** A newer render is on its way (the current one stays up meanwhile). */
  compiling?: boolean
  /** Extra controls on the preview's toolbar (e.g. "Preview with" select). */
  actions?: React.ReactNode
  /**
   * The QA view (<QaPanel>): adds a QA button beside the widths. Rendered only while it shows, so
   * what it computes costs nothing until it is opened.
   */
  qa?: React.ReactNode
  /**
   * The Build view: a click on an element of the preview gives its path in the MJML tree (the
   * source must carry the classes of `withBuildMarks`). The path comes from untrusted markup:
   * check it against the tree before using it.
   */
  onPick?: (path: number[]) => void
  defaultView?: PreviewView
  /** Start in dark mode / with images blocked (stories). */
  defaultDark?: boolean
  defaultImagesOff?: boolean
  className?: string
}

/**
 * The rendered email at desktop or phone width (375px), its HTML source, read-only, or its QA.
 * Two switches change how the render is looked at, never the email: dark mode (the email's own
 * dark styles, or an inversion when it has none) and images off (alt text only).
 *
 * SECURITY: the HTML is untrusted (any workspace member writes the MJML), so it is shown only in
 * a sandboxed iframe, behind the policy of `previewDocument` (lib/builder/preview-frame.ts):
 * no same-origin access to the app (its token, its API), no forms, no popups, no top
 * navigation, none of the email's scripts. The sandbox is empty, except with `onPick`, where it
 * is `allow-scripts` for the one script that policy allows by hash. Never add
 * `allow-same-origin`, never widen that policy for an email's sake, and never render this
 * HTML with dangerouslySetInnerHTML.
 */
export function EmailPreview({ html, compiling, actions, qa, onPick, defaultView = 'desktop', defaultDark = false, defaultImagesOff = false, className }: EmailPreviewProps) {
  const [chosen, setView] = useState<PreviewView>(defaultView)
  const view = chosen === 'qa' && !qa ? 'desktop' : chosen
  const [dark, setDark] = useState(defaultDark)
  const [imagesOff, setImagesOff] = useState(defaultImagesOff)
  const rendered = view === 'desktop' || view === 'mobile'
  const mode = onPick ? 'pick' : 'plain'
  const shown = useMemo(() => {
    let doc = html
    const darkened = dark ? withDarkPreview(doc) : null
    if (darkened) doc = darkened.html
    if (imagesOff) doc = withImagesOff(doc)
    // Last, so the policy is in front of everything else.
    return { doc: previewDocument(doc, mode, { images: !imagesOff }), darkMode: darkened?.mode ?? null }
  }, [html, dark, imagesOff, mode])

  // As source, the email without what Build added to find its elements.
  const source = useMemo(() => (view === 'html' ? withoutBuildMarks(html) : ''), [view, html])

  const frame = useRef<HTMLIFrameElement>(null)
  const pick = useRef(onPick)
  useEffect(() => {
    pick.current = onPick
  })
  useEffect(() => {
    if (mode !== 'pick') return
    const onMessage = (e: MessageEvent) => {
      // Only our own preview frame, and from it only a path (see pickedPath).
      if (!frame.current || e.source !== frame.current.contentWindow) return
      const path = pickedPath(e.data)
      if (path) pick.current?.(path)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [mode])
  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      <div className="flex h-11 shrink-0 items-center gap-3 border-b px-3">
        <Segmented label="Preview" value={view} onChange={setView} options={qa ? [...VIEWS, QA_VIEW] : VIEWS} />
        {rendered && (
          <div role="group" aria-label="Preview as" className="inline-flex shrink-0 border">
            {(
              [
                { on: dark, set: setDark, label: 'Dark mode', icon: Moon },
                { on: imagesOff, set: setImagesOff, label: 'Images off', icon: ImageOff },
              ] as const
            ).map(({ on, set, label, icon: Icon }) => (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                aria-label={label}
                title={label}
                onClick={() => set(!on)}
                className={cn(
                  'inline-flex size-7 items-center justify-center transition-colors not-first:border-l',
                  'focus-visible:relative focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                  on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" aria-hidden />
              </button>
            ))}
          </div>
        )}
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          {compiling && (
            <>
              <Spinner className="size-3.5" />
              {/* The pane is half the window: the word only fits beside the actions on a wide one. */}
              <span className="sr-only min-[1500px]:not-sr-only">Rendering…</span>
            </>
          )}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>
      </div>
      <div className="min-h-0 flex-1 bg-muted">
        {view === 'qa' ? (
          qa
        ) : !html ? (
          <PageLoader label="Rendering…" className="h-full" />
        ) : view === 'html' ? (
          <CodeEditor value={source} language="html" label="Compiled HTML" readOnly />
        ) : (
          <div className="flex h-full flex-col">
            {(shown.darkMode || imagesOff) && (
              <p className="shrink-0 border-b bg-background px-3 py-1.5 text-xs text-muted-foreground">
                {shown.darkMode === 'own' && 'Dark mode: the email’s own dark styles. '}
                {shown.darkMode === 'inverted' && 'Dark mode, approximated: this email has no dark styles, so its colours are inverted as some clients do. Others leave it light. '}
                {imagesOff && 'Images off: what a reader sees before allowing images.'}
              </p>
            )}
          <div className="flex min-h-0 flex-1 justify-center">
            <iframe
              // See the SECURITY note above. A sandbox applies from the frame's next load: a new
              // element per mode, so it is never the previous mode's.
              key={mode}
              ref={frame}
              sandbox={frameSandbox(mode)}
              title="Email preview"
              srcDoc={shown.doc}
              className={cn('h-full border-0 bg-white', view === 'mobile' ? 'w-[375px] border-x' : 'w-full')}
            />
          </div>
          </div>
        )}
      </div>
    </div>
  )
}
