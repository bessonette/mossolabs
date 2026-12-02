import { AlertTriangle, CircleCheck } from 'lucide-react'
import type { PreviewIssue } from '@/hooks/usePreview'
import { cn } from '@/lib/utils'

export type { PreviewIssue }

export interface IssuesPanelProps {
  issues: readonly PreviewIssue[]
  /** Clicking an issue with a line moves the editor's cursor there. */
  onSelect?: (line: number) => void
  className?: string
}

/**
 * Under the code: what the assembly (missing blocks, unknown variables) and MJML's validation
 * found, each with its line in the editor. Quiet when there is nothing.
 */
export function IssuesPanel({ issues, onSelect, className }: IssuesPanelProps) {
  const count = issues.length
  return (
    <section aria-label="Issues" className={cn('flex min-h-0 flex-col border-t', className)}>
      <h2 className="flex h-9 shrink-0 items-center gap-2 px-3 font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">
        {count ? <AlertTriangle className="size-3.5 text-destructive" aria-hidden /> : <CircleCheck className="size-3.5" aria-hidden />}
        Issues
        <span className={cn('tabular-nums', count && 'text-destructive')}>{count}</span>
      </h2>
      {count > 0 && (
        <ul className="max-h-40 min-h-0 overflow-y-auto pb-1">
          {issues.map((issue, i) => {
            const body = (
              <>
                <span className="w-14 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                  {issue.line ? `Line ${issue.line}` : '—'}
                </span>
                <span className="min-w-0">{issue.message}</span>
              </>
            )
            return (
              <li key={`${i}-${issue.line}-${issue.message}`}>
                {issue.line && onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(issue.line!)}
                    className="flex w-full items-baseline gap-3 px-3 py-1 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex items-baseline gap-3 px-3 py-1 text-sm">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
