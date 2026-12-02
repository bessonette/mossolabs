import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { LayoutTemplate, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { TemplateTable } from '@/components/builder/template-table'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { NameDialog } from '@/components/name-dialog'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { useStyles } from '@/hooks/useStyles'
import {
  useCreateTemplate,
  useDeleteTemplate,
  useDuplicateTemplate,
  useTemplates,
  type TemplateSummary,
} from '@/hooks/useTemplates'
import { errorMessage } from '@/lib/errors'
import { plural } from '@/lib/format'
import { STARTER_TEMPLATE } from '@/lib/mjml/starters'

export const Route = createFileRoute('/a/$agency/w/$workspace/')({
  component: TemplatesPage,
})

function TemplatesPage() {
  const { agency, workspace } = Route.useParams()
  const navigate = useNavigate()
  const templates = useTemplates(agency, workspace)
  const styles = useStyles(agency, workspace)
  const create = useCreateTemplate(agency, workspace)
  const duplicate = useDuplicateTemplate(agency, workspace)
  const remove = useDeleteTemplate(agency, workspace)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<TemplateSummary | null>(null)
  const canWrite = useCanWrite(agency) // read-only agency: the banner above says why

  const newButton = (
    <Button variant="brand" onClick={() => setCreating(true)} disabled={!canWrite}>
      <Plus />
      New template
    </Button>
  )

  return (
    <>
      <SectionHeader
        title="Templates"
        description={templates.data ? plural(templates.data.length, 'email') : 'The emails of this workspace.'}
        actions={newButton}
      />
      {templates.isPending || styles.isPending ? (
        <PageLoader />
      ) : templates.error || styles.error ? (
        <ErrorAlert error={templates.error ?? styles.error} />
      ) : templates.data.length === 0 ? (
        <EmptyState
          icon={LayoutTemplate}
          title="No templates yet"
          description="A template is one email: MJML on the left, the rendered email on the right."
        />
      ) : (
        <TemplateTable
          agency={agency}
          workspace={workspace}
          templates={templates.data}
          styles={styles.data}
          duplicatingId={duplicate.isPending ? duplicate.variables : null}
          onDuplicate={(t) =>
            duplicate.mutate(t.id, {
              onSuccess: (copy) => toast.success(`Created “${copy.name}”`),
              onError: (e) => toast.error(errorMessage(e)),
            })
          }
          onDelete={setDeleting}
        />
      )}

      <NameDialog
        open={creating}
        onOpenChange={(open) => {
          setCreating(open)
          if (!open) create.reset()
        }}
        title="New template"
        description="It starts from a short example that uses the brand style."
        label="Template name"
        submitLabel="Create template"
        error={create.error}
        isPending={create.isPending}
        onSubmit={({ name }) =>
          create.mutate(
            { name, mjml: STARTER_TEMPLATE },
            {
              onSuccess: (t) =>
                void navigate({ to: '/a/$agency/w/$workspace/t/$template', params: { agency, workspace, template: String(t.id) } }),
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
        title="Delete this template?"
        description={deleting ? `“${deleting.name}” will be removed for everyone in the workspace. This can't be undone.` : undefined}
        confirmLabel="Delete template"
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
