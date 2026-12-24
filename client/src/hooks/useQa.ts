import { useEffect, useMemo, useState } from 'react'
import type { Asset } from '@/lib/api-client/types'
import { assembleForExport, qaReport, type CountdownLinks, type GoalLinks, type QaReport } from '@/lib/builder'
import { compile, type AssembleInput } from '@/lib/mjml'
import { useDebouncedValue } from './useDebouncedValue'

const NO_COUNTDOWNS: readonly CountdownLinks[] = []
const NO_GOALS: readonly GoalLinks[] = []

/**
 * The QA report of an editor's current state. It reads the email as an export would produce it
 * (not the preview's copy, whose images are signed links and whose selection is outlined), so its
 * size and image addresses are the real ones. Mount it only while the QA view shows: it compiles.
 * Pass a memoised `source`.
 */
export function useQaReport(
  source: Omit<AssembleInput, 'keepLines' | 'assets'>,
  assets: readonly Pick<Asset, 'name' | 'public_url'>[],
  imageBaseUrl: string | null | undefined,
  countdowns: readonly CountdownLinks[] = NO_COUNTDOWNS,
  goals: readonly GoalLinks[] = NO_GOALS,
  ms = 300,
): { report: QaReport | null; checking: boolean } {
  const debounced = useDebouncedValue(source, ms)
  const assembled = useMemo(() => assembleForExport(debounced, assets, imageBaseUrl, countdowns, goals), [debounced, assets, imageBaseUrl, countdowns, goals])
  const [done, setDone] = useState<{ of: typeof assembled; report: QaReport } | null>(null)

  useEffect(() => {
    let cancelled = false
    void compile(assembled.mjml).then((r) => {
      if (cancelled) return
      const report = qaReport({
        html: r.html,
        subject: debounced.subject,
        preheader: debounced.preheader,
        variables: debounced.variables ?? [],
        utm: debounced.utm,
        issues: assembled.warnings.length + r.issues.length,
        banded: assembled.banded,
      })
      setDone({ of: assembled, report })
    })
    return () => {
      cancelled = true
    }
  }, [assembled, debounced])

  return { report: done?.report ?? null, checking: done?.of !== assembled || debounced !== source }
}
