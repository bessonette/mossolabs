import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { UnsavedChangesDialog } from '@/components/builder/unsaved-changes-dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DocEditor } from '@/components/knowledge/doc-editor'
import { MarkdownView } from '@/components/knowledge/markdown-view'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { useDeleteDoc, useDoc, useUpdateDoc, type Doc, type UpdateDocBody } from '@/hooks/useDocs'
import { useUnsavedChangesGuard } from '@/hooks/useEditorGuards'
import { isApiError } from '@/lib/api'
import { fmtDate, fmtRelative } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/w/$workspace_/knowledge/$doc')({
  component: DocPage,
})

function DocPage() {
  const { agency, workspace, doc: id } = Route.useParams()
  const doc = useDoc(agency, workspace, Number(id))

  const back = (
    <Link to="/a/$agency/w/$workspace/knowledge" params={{ agency, workspace }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Knowledge
    </Link>
  )

  if (doc.isPending) {
    return (
      <PageContainer width="narrow">
        <PageLoader />
      </PageContainer>
    )
  }
  if (doc.error || !doc.data) {
    const missing = isApiError(doc.error) && doc.error.status === 404
    return (
      <PageContainer width="narrow">
        <PageHeader eyebrow={back} title={missing ? 'Doc not found' : 'Doc'} />
        <ErrorAlert error={doc.error}>{missing ? 'It may have been deleted, or you cannot open its client.' : undefined}</ErrorAlert>
      </PageContainer>
    )
  }
  // Keyed by id: another doc starts in its own state.
  return <DocView key={doc.data.id} agency={agency} workspace={workspace} doc={doc.data} back={back} />
}

function DocView({ agency, workspace, doc, back }: { agency: string; workspace: string; doc: Doc; back: React.ReactNode }) {
  const navigate = useNavigate()
  const canWrite = useCanWrite(agency)
  const update = useUpdateDoc(agency, workspace, doc.id)
  const remove = useDeleteDoc(agency, workspace)
  // A new doc (nothing written yet) opens ready to write.
  // While editing: the doc's `updated_at` as the edit began (not as a refetch since says).
  const [editingFrom, setEditingFrom] = useState<string | null>(canWrite && doc.body === '' ? doc.updated_at : null)
  const editing = editingFrom !== null
  const [dirty, setDirty] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const blocker = useUnsavedChangesGuard(editing && dirty)

  const stopEditing = () => {
    setEditingFrom(null)
    setDirty(false)
    update.reset()
  }

  const save = (draft: { title: string; body: string }) => {
    // The doc as the edit began: someone else's save in between is a 409, not lost work.
    const body: UpdateDocBody = { updated_at: editingFrom }
    if (draft.title !== doc.title) body.title = draft.title
    if (draft.body !== doc.body) body.body = draft.body
    if (body.title === undefined && body.body === undefined) return stopEditing()
    update.mutate(body, {
      onSuccess: () => {
        stopEditing()
        toast.success('Saved')
      },
    })
  }

  const saved = doc.updated_by
    ? `Last saved by ${doc.updated_by.name}, ${fmtRelative(doc.updated_at)}`
    : `Last saved ${fmtRelative(doc.updated_at)}`

  return (
    <PageContainer width="narrow">
      <PageHeader
        eyebrow={back}
        title={doc.title}
        description={<span title={fmtDate(doc.updated_at, { time: true })}>{saved}</span>}
        actions={
          !editing && (
            <>
              <Button variant="outline" disabled={!canWrite} onClick={() => setEditingFrom(doc.updated_at)}>
                <Pencil />
                Edit
              </Button>
              <Button variant="outline" disabled={!canWrite} onClick={() => setDeleting(true)}>
                <Trash2 />
                Delete
              </Button>
            </>
          )
        }
      />
      {editing ? (
        <DocEditor
          doc={doc}
          onSave={save}
          onCancel={stopEditing}
          onDirtyChange={setDirty}
          isSaving={update.isPending}
          error={update.error}
        />
      ) : doc.body.trim() ? (
        <MarkdownView>{doc.body}</MarkdownView>
      ) : (
        <p className="text-muted-foreground">Nothing written yet.</p>
      )}

      <ConfirmDialog
        open={deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(false)
            remove.reset()
          }
        }}
        title="Delete this doc?"
        description={`“${doc.title}” will be removed for everyone who works on this client, and agents stop reading it. This can't be undone.`}
        confirmLabel="Delete doc"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          remove.mutate(doc.id, {
            onSuccess: () => {
              toast.success(`Deleted “${doc.title}”`)
              void navigate({ to: '/a/$agency/w/$workspace/knowledge', params: { agency, workspace } })
            },
          })
        }
      />
      <UnsavedChangesDialog open={blocker.status === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </PageContainer>
  )
}
