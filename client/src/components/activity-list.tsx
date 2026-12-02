import { ArrowRight, History } from 'lucide-react'
import { EmptyState } from '@/components/query-state'
import type { Activity } from '@/lib/api-client/types'
import { humanize } from '@/lib/constants'
import { EMPTY, fmtDate, fmtRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

/** "Admin User updated the project" — model events read as verbs; hand-written entries keep their text. */
const VERBS: Record<string, string> = { created: 'created', updated: 'updated', deleted: 'deleted' }

const show = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return EMPTY
  if (typeof v === 'string') return v
  return JSON.stringify(v)
}

/** One row per changed field: `field: old → new` (a create lists the starting values). */
function Changes({ changes }: { changes: Activity['changes'] }) {
  const after = changes.attributes ?? {}
  const before = changes.old ?? {}
  const keys = Object.keys(after)
  if (!keys.length) return null
  const isCreate = Object.keys(before).length === 0
  return (
    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {keys.map((k) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{humanize(k)}</dt>
          <dd className="min-w-0 break-words">
            {isCreate ? (
              show(after[k])
            ) : (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className="text-muted-foreground line-through decoration-muted-foreground/50">{show(before[k])}</span>
                <ArrowRight aria-label="changed to" className="size-3.5 text-muted-foreground" />
                <span>{show(after[k])}</span>
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export interface ActivityListProps {
  activities: readonly Activity[]
  /** What the log is about, for the sentence: "Admin User updated this project". */
  subject?: string
  className?: string
}

/** An activity log (newest first): who did what, when, and which fields changed. */
export function ActivityList({ activities, subject = 'this project', className }: ActivityListProps) {
  if (!activities.length) {
    return <EmptyState variant="plain" icon={History} title="No activity yet" description="Changes will show up here." />
  }
  return (
    <ol className={cn('divide-y', className)}>
      {activities.map((a) => {
        const verb = a.event ? VERBS[a.event] : undefined
        return (
          <li key={a.id} className="py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="text-sm">
                <span className="font-medium">{a.causer?.name ?? 'System'}</span>{' '}
                {verb ? `${verb} ${subject}` : a.description}
              </p>
              <time dateTime={a.created_at} title={fmtDate(a.created_at, { time: true })} className="text-sm text-muted-foreground">
                {fmtRelative(a.created_at)}
              </time>
            </div>
            <Changes changes={a.changes} />
          </li>
        )
      })}
    </ol>
  )
}
