import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Clock, Link2Off } from 'lucide-react'
import { toast } from 'sonner'
import { AuthCard, AuthShell } from '@/components/auth-card'
import { GoalUpdateForm } from '@/components/goals/goal-update-form'
import { GoalUpdateList } from '@/components/goals/goal-update-list'
import { PageLoader } from '@/components/query-state'
import { usePublicGoal, useUpdatePublicGoal } from '@/hooks/useGoalLinks'
import { isApiError } from '@/lib/api'
import { fmtDate } from '@/lib/format'
import { goalSummary } from '@/lib/live-elements'

export const Route = createFileRoute('/u')({
  component: GoalUpdatePage,
})

/**
 * A client's update link for a goal (GoalLink): `/u#{secret}`, no account. The secret is after the
 * `#`, so the browser never sends it in an address; it goes to the API in the Authorization header.
 * The client changes the total and the supporter count, nothing else.
 */
function GoalUpdatePage() {
  const [secret] = useState(() => (typeof window === 'undefined' ? '' : decodeURIComponent(window.location.hash.slice(1))))
  const goal = usePublicGoal(secret)
  const save = useUpdatePublicGoal(secret)

  if (secret === '') {
    return (
      <AuthCard icon={Link2Off} title="This page needs the whole link" description="Open the link you were sent. Everything after the # is part of it." />
    )
  }
  if (goal.isPending) {
    return (
      <AuthShell>
        <PageLoader label="Loading…" />
      </AuthShell>
    )
  }
  if (goal.isError) {
    const ended = isApiError(goal.error) && goal.error.status === 410
    return (
      <AuthCard
        icon={ended ? Clock : Link2Off}
        title={ended ? 'This link has ended' : 'This link does not work'}
        description={isApiError(goal.error) ? goal.error.message : 'Try again in a moment.'}
      />
    )
  }

  const { goal: g, client, agency, link, updates } = goal.data
  return (
    <AuthCard
        width="md"
        title={g.name}
        description={
          <>
            {client}, with {agency}. Now: <span className="tabular-nums">{goalSummary(g)}</span>.
          </>
        }
        footer={
          <p className="text-xs text-muted-foreground">
            This link is for {link.name}
            {link.expires_at ? ` and works until ${fmtDate(link.expires_at)}` : ''}. It changes only these numbers; the client’s website shows them within a minute.
          </p>
        }
      >
        <GoalUpdateForm
          key={`${g.current}:${g.supporters}`}
          goal={g}
          error={save.error}
          isPending={save.isPending}
          onSubmit={(body) => save.mutate(body, { onSuccess: () => toast.success('Saved. The website shows it within a minute.') })}
        />
        <section className="mt-8 flex flex-col gap-3">
          <h2 className="font-mono text-xs tracking-wide text-muted-foreground uppercase">Recent changes</h2>
          <GoalUpdateList changes={updates} format={g.format} currency={g.currency} />
        </section>
      </AuthCard>
  )
}
