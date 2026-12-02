import { useMemo, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { StyleList } from '@/components/builder/style-list'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { NameDialog } from '@/components/name-dialog'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { useCreateStyle, useDeleteStyle, useStyles, type Style } from '@/hooks/useStyles'
import { useTemplates } from '@/hooks/useTemplates'

export const Route = createFileRoute('/a/$agency/w/$workspace/styles')({
  component: StylesPage,
})

function StylesPage() {
  const { agency, workspace } = Route.useParams()
  const navigate = useNavigate()
  const styles = useStyles(agency, workspace)
  const templates = useTemplates(agency, workspace)
  const create = useCreateStyle(agency, workspace)
  const remove = useDeleteStyle(agency, workspace)
  const [creating, setCreating] = useState(false)
  const canWrite = useCanWrite(agency) // read-only agency: the banner above says why
  const [deleting, setDeleting] = useState<Style | null>(null)

  const usage = useMemo(() => {
    const out: Record<number, number> = {}
    for (const t of templates.data ?? []) if (t.style_id) out[t.style_id] = (out[t.style_id] ?? 0) + 1
    return out
  }, [templates.data])

  return (
    <>
      <SectionHeader
        title="Styles"
        description="The brand style applies to every email. An overlay changes some of it for the templates that wear it."
        actions={
          <Button variant="brand" onClick={() => setCreating(true)} disabled={!canWrite}>
            <Plus />
            New overlay
          </Button>
        }
      />
      {styles.isPending ? (
        <PageLoader />
      ) : styles.error ? (
        <ErrorAlert error={styles.error} />
      ) : (
        <StyleList agency={agency} workspace={workspace} styles={styles.data} usage={usage} onDelete={setDeleting} />
      )}

      <NameDialog
        open={creating}
        onOpenChange={(open) => {
          setCreating(open)
          if (!open) create.reset()
        }}
        title="New overlay"
        description="It starts empty, so it looks like the brand style until you change something."
        label="Overlay name"
        submitLabel="Create overlay"
        error={create.error}
        isPending={create.isPending}
        onSubmit={({ name }) =>
          create.mutate(
            { name },
            {
              onSuccess: (s) =>
                void navigate({ to: '/a/$agency/w/$workspace/styles/$style', params: { agency, workspace, style: String(s.id) } }),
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
        title="Delete this overlay?"
        description={
          deleting
            ? `Templates wearing “${deleting.name}” go back to the brand style alone. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete overlay"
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
