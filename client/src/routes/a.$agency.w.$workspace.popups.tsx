import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { MessageSquare, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { NewPopupDialog } from '@/components/popups/new-popup-dialog'
import { PopupTable } from '@/components/popups/popup-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { useCreatePopup, useDeletePopup, usePopups, type PopupSummary } from '@/hooks/usePopups'
import { useStyles } from '@/hooks/useStyles'
import { plural } from '@/lib/format'
// From document.ts itself, not the index: the index brings Puck, which only the editor needs.
import { popupDefaults, starterDocument } from '@/lib/popups/document'

export const Route = createFileRoute('/a/$agency/w/$workspace/popups')({
  component: PopupsPage,
})

function PopupsPage() {
  const { agency, workspace } = Route.useParams()
  const navigate = useNavigate()
  const popups = usePopups(agency, workspace)
  const styles = useStyles(agency, workspace)
  const create = useCreatePopup(agency, workspace)
  const remove = useDeletePopup(agency, workspace)
  const [creating, setCreating] = useState(false)
  const canWrite = useCanWrite(agency) // read-only agency: the banner above says why
  const [deleting, setDeleting] = useState<Pick<PopupSummary, 'id' | 'name'> | null>(null)

  return (
    <>
      <SectionHeader
        title="Pop-ups"
        description={popups.data ? plural(popups.data.length, 'pop-up') : 'Pop-ups and bars for this client’s website.'}
        actions={
          <Button variant="brand" onClick={() => setCreating(true)} disabled={!canWrite}>
            <Plus />
            New pop-up
          </Button>
        }
      />
      {popups.isPending ? (
        <PageLoader />
      ) : popups.error ? (
        <ErrorAlert error={popups.error} />
      ) : popups.data.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No pop-ups yet"
          description="A pop-up, slide-in or bar for this client’s website: an offer, a countdown to a sale, a notice."
        />
      ) : (
        <PopupTable agency={agency} workspace={workspace} popups={popups.data} onDelete={setDeleting} />
      )}

      <NewPopupDialog
        open={creating}
        onOpenChange={(open) => {
          setCreating(open)
          if (!open) create.reset()
        }}
        error={create.error}
        isPending={create.isPending}
        onSubmit={(body) =>
          create.mutate(
            // Starts from the brand's colours and fonts (a sensible fallback if styles have not loaded).
            { ...body, data: starterDocument(body.kind, popupDefaults(styles.data?.find((s) => s.is_base)?.settings)) },
            {
              onSuccess: (p) =>
                void navigate({ to: '/a/$agency/w/$workspace/popups/$popup', params: { agency, workspace, popup: String(p.id) } }),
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
        title="Delete this pop-up?"
        description={deleting ? `“${deleting.name}” will be deleted. This can't be undone.` : undefined}
        confirmLabel="Delete pop-up"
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
