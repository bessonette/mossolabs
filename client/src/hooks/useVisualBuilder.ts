import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import type { CodeEditorHandle } from '@/components/builder/code-editor'
import type { SourceView } from '@/components/builder/source-pane'
import {
  emptyHistory,
  insertNew,
  scopeOf,
  selectionAtOffset,
  itemOf,
  sourceReducer,
  treeOf,
  validSelection,
  type Edit,
} from '@/lib/builder'
import { nodeAt } from '@/lib/mjml'
import { useUser } from './useAuth'

// ---- Code or Build, remembered per user ---------------------------------------------------
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const readView = (key: string): SourceView => {
  try {
    return localStorage.getItem(key) === 'build' ? 'build' : 'code'
  } catch {
    return 'code'
  }
}

/** Which view the editors open in (localStorage `editor-view:{user id}`). */
export function useEditorView(): [SourceView, (view: SourceView) => void] {
  const id = useUser().data?.id
  const key = `editor-view:${id ?? 'guest'}`
  const view = useSyncExternalStore(subscribe, () => readView(key), () => 'code' as const)
  const set = useCallback(
    (v: SourceView) => {
      try {
        localStorage.setItem(key, v)
      } catch {
        // Private mode: the choice lasts this page.
      }
      listeners.forEach((l) => l())
    },
    [key],
  )
  return [view, set]
}

/**
 * An editor's MJML with its two views. The source text is the one document: the code editor
 * and the Build view both change it, every change goes into one undo history (typing in one
 * field, or in the code, is one step), and switching views never touches it.
 */
export function useVisualBuilder({
  initial,
  kind,
  editor,
  blocks,
}: {
  initial: string
  kind: 'template' | 'block'
  editor: React.RefObject<CodeEditorHandle | null>
  /** The workspace's blocks: an included block is placed like what it holds. */
  blocks: readonly { slug: string; mjml: string }[]
}) {
  const [state, dispatch] = useReducer(sourceReducer, { value: initial, history: emptyHistory })
  const [view, storeView] = useEditorView()
  const [selected, setSelected] = useState<number[] | null>(null)
  const [picked, setPicked] = useState(0)
  const reveal = useRef<{ offset: number } | { line: number } | null>(null)

  const tree = treeOf(state.value)
  const scope = useMemo(() => scopeOf(tree, kind), [tree, kind])
  const selection = useMemo(() => validSelection(tree, scope, selected), [tree, scope, selected])
  const selectedNode = useMemo(() => (selection ? nodeAt(tree, selection) : undefined), [tree, selection])

  const change = useCallback((value: string, key: string | null = null) => dispatch({ type: 'change', value, key, now: Date.now() }), [])
  const edit = useCallback(
    (e: Edit, key?: string) => {
      change(e.src, key ?? null)
      setSelected(e.select)
    },
    [change],
  )

  /**
   * A click in the preview (EmailPreview's onPick). The path comes from the preview frame, which
   * holds untrusted markup: it only ever becomes a selection, and `validSelection` drops one
   * that is not a node the outline shows.
   */
  const pick = useCallback((path: number[]) => {
    setSelected(path)
    setPicked((n) => n + 1)
  }, [])

  /** Code -> Build selects the node under the code cursor; Build -> Code puts the cursor on the selection. */
  const setView = (v: SourceView) => {
    if (v === view) return
    if (v === 'build' && scope) {
      const offset = editor.current?.cursorOffset()
      const at = offset != null ? selectionAtOffset(tree, scope, offset) : null
      if (at) setSelected(at)
    }
    if (v === 'code' && selectedNode) reveal.current = { offset: selectedNode.start }
    storeView(v)
  }

  const revealNow = useCallback(() => {
    const r = reveal.current
    reveal.current = null
    if (!r) return
    // The code editor mounts with the view: wait a frame so it can measure and scroll.
    requestAnimationFrame(() => ('offset' in r ? editor.current?.goToOffset(r.offset) : editor.current?.goToLine(r.line)))
  }, [editor])
  useEffect(() => {
    if (view === 'code') revealNow()
  }, [view, revealNow])
  const showInCode = (target: { offset: number } | { line: number }) => {
    reveal.current = target
    if (view === 'code') revealNow()
    else storeView('code')
  }

  // Undo / redo shortcuts in Build. Fields keep their own (the browser's) undo while focused.
  useEffect(() => {
    if (view !== 'build') return
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const k = e.key.toLowerCase()
      if (k !== 'z' && k !== 'y') return
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault()
      dispatch({ type: k === 'y' || e.shiftKey ? 'redo' : 'undo' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view])

  /** The toolbar's Insert block / Insert image: at the code cursor, or where the selection says in Build. */
  const insertSnippet = (snippet: string) => {
    const item = itemOf(snippet, blocks)
    if (view === 'code' || !scope || !item) {
      editor.current?.insert(snippet)
      return
    }
    edit(insertNew(state.value, tree, scope, selection, item))
  }

  return {
    mjml: state.value,
    /** For the code editor's onChange. */
    change,
    edit,
    view,
    setView,
    selected: selection,
    setSelected,
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    canUndo: state.history.past.length > 0,
    canRedo: state.history.future.length > 0,
    showInCode,
    insertSnippet,
    pick,
    /** Counts the picks, so the Build view can bring the picked element's properties forward. */
    picked,
  }
}
