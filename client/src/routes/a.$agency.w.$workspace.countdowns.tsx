import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { CountdownDialog } from '@/components/popups/countdown-dialog'
import { CountdownTable } from '@/components/popups/countdown-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { useCountdowns, useDeleteLiveElement, useSaveCountdown, type Countdown } from '@/hooks/useLiveElements'
import { plural } from '@/lib/format'
import { usedByText } from '@/lib/live-elements'

export const Route = createFileRoute('/a/$agency/w/$workspace/countdowns')({
  component: CountdownsPage,
})

function CountdownsPage() {
  const { agency, workspace } = Route.useParams()
  const countdowns = useCountdowns(agency, workspace)
  const save = useSaveCountdown(agency, workspace)
  const remove = useDeleteLiveElement(agency, workspace, 'countdowns')
  const canWrite = useCanWrite(agency)
  // `null`: a new one; a countdown: editing it; undefined: closed.
  const [editing, setEditing] = useState<Countdown | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Countdown | null>(null)

  return (
    <>
      <SectionHeader
        title="Countdowns"
        description={countdowns.data ? plural(countdowns.data.length, 'countdown') : 'Countdowns this client’s pop-ups show.'}
        actions={
          <Button variant="brand" onClick={() => setEditing(null)} disabled={!canWrite}>
            <Plus />
            New countdown
          </Button>
        }
      />
      {countdowns.isPending ? (
        <PageLoader />
      ) : countdowns.error ? (
        <ErrorAlert error={countdowns.error} />
      ) : countdowns.data.length === 0 ? (
        <EmptyState
          icon={Timer}
          title="No countdowns yet"
          description="A countdown to the end of a sale, or a few minutes for each visitor. Make one here, then add it to a pop-up."
        />
      ) : (
        <CountdownTable countdowns={countdowns.data} onEdit={setEditing} onDelete={setDeleting} />
      )}

      <CountdownDialog
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(undefined)
            save.reset()
          }
        }}
        countdown={editing}
        error={save.error}
        isPending={save.isPending}
        onSubmit={(body) =>
          save.mutate(
            { id: editing?.id, body },
            {
              onSuccess: (c) => {
                toast.success(editing ? `Saved “${c.name}”` : `Created “${c.name}”`)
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
        title="Delete this countdown?"
        description={
          deleting
            ? deleting.used_by.length
              ? `“${deleting.name}” is in ${usedByText(deleting.used_by)}. They will show nothing in its place until you choose another and publish again.`
              : `“${deleting.name}” will be deleted. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete countdown"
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
