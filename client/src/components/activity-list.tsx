import { ArrowRight, History } from 'lucide-react'
import { EmptyState } from '@/components/query-state'
import type { Activity } from '@/lib/api-client/types'
import { humanize } from '@/lib/constants'
import { EMPTY, fmtDate, fmtRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

/** "Admin User updated this workspace" — model events read as verbs; hand-written entries keep their text. */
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

/** The record's name from its changes (`name` is what agencies and workspaces log). */
const nameOf = (changes: Activity['changes']): string | undefined => {
  const name = changes.attributes?.name ?? changes.old?.name
  return typeof name === 'string' && name ? `“${name}”` : undefined
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)

/** Hand-written entries (server `activity()->log()`), told from what they recorded in `properties`. */
function custom(a: Activity): string | undefined {
  const p = a.properties
  const name = text(p.name)
  const role = text(p.role)
  switch (a.event) {
    case 'member_role_changed':
      return name && role ? `changed ${name}'s role from ${text(p.old) ?? 'unknown'} to ${role}` : undefined
    case 'member_removed':
      return name ? `removed ${name}` : undefined
    case 'member_left':
      return 'left the agency'
    case 'member_joined':
      return role ? `joined as ${role}` : 'joined'
    case 'invite_created':
      return text(p.email) ? `created an invite for ${text(p.email)}` : 'created an invite'
    case 'invite_revoked':
      return text(p.email) ? `revoked the invite for ${text(p.email)}` : 'revoked an invite'
    case 'workspace_members_changed':
      return 'changed who is assigned to a workspace'
    default:
      return undefined
  }
}

/** "updated this workspace" / "created “Aurora Coffee”" / "removed Ana Lima" / the entry's own text. */
function sentence(a: Activity, subject?: string): React.ReactNode {
  const verb = a.event ? VERBS[a.event] : undefined
  const what = subject ?? nameOf(a.changes)
  if (verb && what) return `${verb} ${what}`
  const told = custom(a)
  if (told) return told
  return (
    <>
      <span aria-hidden className="text-muted-foreground">
        ·{' '}
      </span>
      {a.description}
    </>
  )
}

export interface ActivityListProps {
  activities: readonly Activity[]
  /**
   * What the log is about, for the sentence: "Admin User updated this workspace". Omit for a log
   * that mixes records (an agency's): each entry then names its record ("created “Aurora Coffee”").
   */
  subject?: string
  className?: string
}

/** An activity log (newest first): who did what, when, and which fields changed. */
export function ActivityList({ activities, subject, className }: ActivityListProps) {
  if (!activities.length) {
    return <EmptyState variant="plain" icon={History} title="No activity yet" description="Changes will show up here." />
  }
  return (
    <ol className={cn('divide-y', className)}>
      {activities.map((a) => {
        return (
          <li key={a.id} className="py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="text-sm">
                <span className="font-medium">{a.causer?.name ?? 'System'}</span>{' '}
                {sentence(a, subject)}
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
