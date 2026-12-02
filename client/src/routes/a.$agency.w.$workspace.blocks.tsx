import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Blocks, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { BlockTable } from '@/components/builder/block-table'
import { NewBlockDialog } from '@/components/builder/new-block-dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { useBlocks, useCreateBlock, useDeleteBlock, type Block } from '@/hooks/useBlocks'
import { plural } from '@/lib/format'
import { STARTER_BLOCK } from '@/lib/mjml/starters'

export const Route = createFileRoute('/a/$agency/w/$workspace/blocks')({
  component: BlocksPage,
})

function BlocksPage() {
  const { agency, workspace } = Route.useParams()
  const navigate = useNavigate()
  const blocks = useBlocks(agency, workspace)
  const create = useCreateBlock(agency, workspace)
  const remove = useDeleteBlock(agency, workspace)
  const [creating, setCreating] = useState(false)
  const canWrite = useCanWrite(agency) // read-only agency: the banner above says why
  const [deleting, setDeleting] = useState<Pick<Block, 'id' | 'name' | 'slug'> | null>(null)

  return (
    <>
      <SectionHeader
        title="Blocks"
        description={blocks.data ? plural(blocks.data.length, 'block') : 'Reusable pieces of MJML.'}
        actions={
          <Button variant="brand" onClick={() => setCreating(true)} disabled={!canWrite}>
            <Plus />
            New block
          </Button>
        }
      />
      {blocks.isPending ? (
        <PageLoader />
      ) : blocks.error ? (
        <ErrorAlert error={blocks.error} />
      ) : blocks.data.length === 0 ? (
        <EmptyState
          icon={Blocks}
          title="No blocks yet"
          description="A block is a header, a footer or any piece you repeat. Templates include it by its slug."
        />
      ) : (
        <BlockTable agency={agency} workspace={workspace} blocks={blocks.data} onDelete={setDeleting} />
      )}

      <NewBlockDialog
        open={creating}
        onOpenChange={(open) => {
          setCreating(open)
          if (!open) create.reset()
        }}
        error={create.error}
        isPending={create.isPending}
        onSubmit={(body) =>
          create.mutate(
            { ...body, mjml: STARTER_BLOCK },
            {
              onSuccess: (b) =>
                void navigate({ to: '/a/$agency/w/$workspace/blocks/$block', params: { agency, workspace, block: String(b.id) } }),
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
        title="Delete this block?"
        description={
          deleting
            ? `Templates and blocks that include “${deleting.slug}” will show a warning instead of it. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete block"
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
