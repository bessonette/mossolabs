import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus, Target } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { GoalDialog } from '@/components/popups/goal-dialog'
import { GoalTable } from '@/components/popups/goal-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { useDeleteLiveElement, useGoals, useSaveGoal, type Goal } from '@/hooks/useLiveElements'
import { plural } from '@/lib/format'
import { usedByText } from '@/lib/live-elements'

export const Route = createFileRoute('/a/$agency/w/$workspace/goals')({
  component: GoalsPage,
})

function GoalsPage() {
  const { agency, workspace } = Route.useParams()
  const goals = useGoals(agency, workspace)
  const save = useSaveGoal(agency, workspace)
  const remove = useDeleteLiveElement(agency, workspace, 'goals')
  const canWrite = useCanWrite(agency)
  // `null`: a new one; a goal: editing it; undefined: closed.
  const [editing, setEditing] = useState<Goal | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Goal | null>(null)

  return (
    <>
      <SectionHeader
        title="Goals"
        description={goals.data ? plural(goals.data.length, 'goal') : 'Goals this client’s pop-ups show as a thermometer.'}
        actions={
          <Button variant="brand" onClick={() => setEditing(null)} disabled={!canWrite}>
            <Plus />
            New goal
          </Button>
        }
      />
      {goals.isPending ? (
        <PageLoader />
      ) : goals.error ? (
        <ErrorAlert error={goals.error} />
      ) : goals.data.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Money raised, pledges, sign-ups: a number moving towards a target. Make one here, then add it to a pop-up."
        />
      ) : (
        <GoalTable goals={goals.data} onEdit={setEditing} onDelete={setDeleting} />
      )}

      <GoalDialog
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(undefined)
            save.reset()
          }
        }}
        goal={editing}
        error={save.error}
        isPending={save.isPending}
        onSubmit={(body) =>
          save.mutate(
            { id: editing?.id, body },
            {
              onSuccess: (g) => {
                toast.success(editing ? `Saved “${g.name}”` : `Created “${g.name}”`)
                setEditing(undefined)
              },
            },
          )
        }
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null)
            remove.reset()
          }
        }}
        title="Delete this goal?"
        description={
          deleting
            ? deleting.used_by.length
              ? `“${deleting.name}” is in ${usedByText(deleting.used_by)}. They will show nothing in its place until you choose another and publish again.`
              : `“${deleting.name}” will be deleted. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete goal"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(`Deleted “${deleting.name}”`)
              setDeleting(null)
            },
          })
        }
      />
    </>
  )
}
