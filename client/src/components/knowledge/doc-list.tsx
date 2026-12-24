import { Link } from '@tanstack/react-router'
import type { DocSummary } from '@/hooks/useDocs'
import { fmtDate, fmtRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface DocListProps {
  agency: string
  workspace: string
  docs: readonly DocSummary[]
  /** "Now" for the relative times (stories pin it). */
  now?: Date
  /** Results for an older search while the new one loads. */
  stale?: boolean
  className?: string
}

/** A client's docs by title: each with its opening words and who saved it last, and when. */
export function DocList({ agency, workspace, docs, now, stale, className }: DocListProps) {
  return (
    <ul className={cn('divide-y border', stale && 'opacity-60 transition-opacity', className)} aria-busy={stale}>
      {docs.map((d) => (
        <li key={d.id} className="relative px-4 py-3 hover:bg-accent/50">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <Link
              to="/a/$agency/w/$workspace/knowledge/$doc"
              params={{ agency, workspace, doc: String(d.id) }}
              // The whole row is the link's target; the text stays selectable.
              className="font-semibold underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {d.title}
            </Link>
            <span className="text-xs text-muted-foreground" title={fmtDate(d.updated_at, { time: true })}>
              {d.updated_by ? `${d.updated_by.name}, ` : ''}
              {fmtRelative(d.updated_at, now)}
            </span>
          </div>
          <p className={cn('mt-1 line-clamp-2 text-sm', d.excerpt ? 'text-muted-foreground' : 'text-muted-foreground/70 italic')}>
            {d.excerpt || 'Nothing written yet.'}
          </p>
        </li>
      ))}
    </ul>
  )
}
