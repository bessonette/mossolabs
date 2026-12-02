import { useState } from 'react'
import { Users } from 'lucide-react'
import { EmptyState, ErrorAlert, Spinner } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import type { Member } from '@/lib/api-client/types'

export interface WorkspaceMembersFormProps {
  /** The agency's `member`-role people (owners and admins already see every workspace). */
  members: readonly Member[]
  /** Who is assigned now (`WorkspaceResource.member_ids`). */
  assignedIds: readonly number[]
  /** Called with the whole new list (the endpoint replaces it). */
  onSubmit: (userIds: number[]) => void
  error?: unknown
  isPending?: boolean
}

/** Checkbox list: which `member`-role people can see this workspace. */
export function WorkspaceMembersForm({ members, assignedIds, onSubmit, error, isPending }: WorkspaceMembersFormProps) {
  const [selected, setSelected] = useState<Set<number>>(() => new Set(assignedIds))
  const dirty = selected.size !== assignedIds.length || assignedIds.some((id) => !selected.has(id))

  if (!members.length) {
    return (
      <EmptyState
        variant="plain"
        icon={Users}
        title="No one to assign"
        description="Only people with the member role need assigning. Owners and admins see every workspace."
      />
    )
  }

  const toggle = (id: number, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  return (
    <form
      aria-label="Assigned members"
      aria-busy={isPending}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(members.filter((m) => selected.has(m.id)).map((m) => m.id))
      }}
    >
      {!!error && <ErrorAlert compact error={error} />}
      <fieldset className="flex flex-col gap-1">
        <legend className="sr-only">Members who can see this workspace</legend>
        {members.map((m) => (
          <label
            key={m.id}
            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-accent/50 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
          >
            <input
              type="checkbox"
              className="size-4 accent-foreground focus-visible:outline-none"
              checked={selected.has(m.id)}
              onChange={(e) => toggle(m.id, e.target.checked)}
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{m.name}</span>
              <span className="block text-sm text-muted-foreground">{m.email}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div>
        <Button type="submit" disabled={isPending || !dirty}>
          {isPending && <Spinner />}
          Save members
        </Button>
      </div>
    </form>
  )
}
