import { useEffect, useRef } from 'react'
import { useBlocker } from '@tanstack/react-router'

/**
 * Hold navigation while an editor has unsaved changes: in-app links wait for the returned
 * `proceed` / `reset` (render <UnsavedChangesDialog> from it), and closing or reloading the tab
 * gets the browser's own prompt.
 */
export function useUnsavedChangesGuard(dirty: boolean) {
  return useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: () => dirty,
    withResolver: true,
  })
}

/** Ctrl+S / Cmd+S anywhere on the page runs `onSave` instead of the browser's "Save page". */
export function useSaveShortcut(onSave: () => void) {
  const ref = useRef(onSave)
  useEffect(() => {
    ref.current = onSave
  }, [onSave])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        ref.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
