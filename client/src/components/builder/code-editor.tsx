import { useImperativeHandle, useMemo, useRef } from 'react'
import CodeMirror, { EditorView, Prec, type Extension, type ReactCodeMirrorRef } from '@uiw/react-codemirror'
import { css } from '@codemirror/lang-css'
import { html } from '@codemirror/lang-html'
import { xml } from '@codemirror/lang-xml'
import { useTheme } from '@/hooks/useTheme'
import { MJML_ELEMENTS, MJML_GLOBAL_ATTRIBUTES } from '@/lib/builder'
import { cn } from '@/lib/utils'

// CodeMirror and its languages are only imported by the editor routes, so they ship in those
// routes' chunks, never the main bundle.

export type CodeLanguage = 'mjml' | 'css' | 'html'

/** What a page can do to the editor from outside (the insert-block menu, the issues panel). */
export interface CodeEditorHandle {
  /** Replace the selection (or insert at the cursor) with `text`, then focus the editor. */
  insert: (text: string) => void
  /** Put the cursor at the start of `line` (1-based), scroll it into view and focus. */
  goToLine: (line: number) => void
  /** Put the cursor at `offset` (0-based, in the text), scroll it into view and focus. */
  goToOffset: (offset: number) => void
  /** Where the cursor is, as an offset in the text (null before the editor is ready). */
  cursorOffset: () => number | null
}

export interface CodeEditorProps {
  value: string
  onChange?: (value: string) => void
  language: CodeLanguage
  /** The accessible name of the editing area, e.g. "MJML". */
  label: string
  readOnly?: boolean
  className?: string
  ref?: React.Ref<CodeEditorHandle>
}

const LANGUAGES: Record<CodeLanguage, () => Extension> = {
  mjml: () => xml({ elements: MJML_ELEMENTS, attributes: MJML_GLOBAL_ATTRIBUTES }),
  css: () => css(),
  html: () => html(),
}

/** The app's surface colours and the mono font, over CodeMirror's light or dark theme. */
const appTheme = (dark: boolean) =>
  Prec.highest(
    EditorView.theme(
      {
        '&': { backgroundColor: 'var(--background)', color: 'var(--foreground)', height: '100%' },
        '.cm-scroller': { fontFamily: 'inherit', lineHeight: '1.6' },
        '.cm-gutters': { backgroundColor: 'var(--background)', color: 'var(--muted-foreground)', borderRight: '1px solid var(--border)' },
        '.cm-activeLine': { backgroundColor: 'color-mix(in oklab, var(--secondary) 60%, transparent)' },
        '.cm-activeLineGutter': { backgroundColor: 'var(--secondary)', color: 'var(--foreground)' },
        '&.cm-focused': { outline: 'none' },
        '.cm-tooltip': { border: '1px solid var(--border)', backgroundColor: 'var(--popover)', color: 'var(--popover-foreground)' },
        '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'var(--primary)', color: 'var(--primary-foreground)' },
      },
      { dark },
    ),
  )

/** A CodeMirror editor for MJML, CSS or (read-only) HTML, in the app's light/dark theme. */
export function CodeEditor({ value, onChange, language, label, readOnly, className, ref }: CodeEditorProps) {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  const cm = useRef<ReactCodeMirrorRef>(null)

  useImperativeHandle(ref, () => ({
    insert: (text) => {
      const view = cm.current?.view
      if (!view) return
      view.dispatch(view.state.replaceSelection(text), { scrollIntoView: true })
      view.focus()
    },
    goToLine: (line) => {
      const view = cm.current?.view
      if (!view) return
      const doc = view.state.doc
      const at = doc.line(Math.min(Math.max(1, Math.round(line)), doc.lines)).from
      view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'center' }) })
      view.focus()
    },
    goToOffset: (offset) => {
      const view = cm.current?.view
      if (!view) return
      const at = Math.min(Math.max(0, offset), view.state.doc.length)
      view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'center' }) })
      view.focus()
    },
    cursorOffset: () => cm.current?.view?.state.selection.main.head ?? null,
  }))

  const extensions = useMemo(
    () => [
      LANGUAGES[language](),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': label }),
      appTheme(dark),
    ],
    [language, label, dark],
  )

  return (
    <div className={cn('h-full min-h-0 overflow-hidden font-mono text-[13px]', className)} data-slot="code-editor">
      <CodeMirror
        ref={cm}
        className="h-full"
        value={value}
        onChange={onChange}
        extensions={extensions}
        theme={dark ? 'dark' : 'light'}
        readOnly={readOnly}
        editable={!readOnly}
        height="100%"
        basicSetup={{ foldGutter: true, highlightActiveLine: !readOnly, highlightActiveLineGutter: !readOnly }}
      />
    </div>
  )
}
