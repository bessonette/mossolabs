import { useEffect, useMemo, useState } from 'react'
import { assemble, compile, type AssembleInput } from '@/lib/mjml'
import { useDebouncedValue } from './useDebouncedValue'

/** One line of the issues panel: an assembly warning (includes, variables) or an MJML validation error. */
export type PreviewIssue = { message: string; line?: number; source: 'assemble' | 'mjml'; tagName?: string; /** An unset `var(--name)`. */ variable?: string }

export type PreviewState = {
  /** The last HTML that compiled (kept while the next one compiles, or when it fails). '' before the first. */
  html: string
  issues: PreviewIssue[]
  /** A newer version of the source is waiting for its render. */
  compiling: boolean
}

type Compiled = { mjml: string; html: string; issues: PreviewIssue[] }

/**
 * The live preview of an editor: assemble (with `keepLines`, so issue lines are the editor's) and
 * compile, `ms` after the input stops changing. Pass a memoised `input` (a new object each render
 * restarts the wait). Compiling is async and never blocks typing; the last good HTML stays up meanwhile.
 */
export function usePreview(input: Omit<AssembleInput, 'keepLines'>, ms = 300): PreviewState {
  const debounced = useDebouncedValue(input, ms)
  const assembled = useMemo(() => assemble({ ...debounced, keepLines: true }), [debounced])
  const [compiled, setCompiled] = useState<Compiled | null>(null)

  useEffect(() => {
    let cancelled = false
    void compile(assembled.mjml).then((r) => {
      if (cancelled) return
      const issues = r.issues.map((i) => ({ ...i, source: 'mjml' as const }))
      // A failed compile has no HTML: keep showing the previous render under its errors.
      setCompiled((prev) => ({ mjml: assembled.mjml, html: r.html || prev?.html || '', issues }))
    })
    return () => {
      cancelled = true
    }
  }, [assembled.mjml])

  const issues = useMemo<PreviewIssue[]>(
    () => [
      ...assembled.warnings.map((w) => ({ ...w, source: 'assemble' as const })),
      ...(compiled?.issues ?? []),
    ].sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity)),
    [assembled.warnings, compiled?.issues],
  )

  return {
    html: compiled?.html ?? '',
    issues,
    compiling: compiled?.mjml !== assembled.mjml || debounced !== input,
  }
}
