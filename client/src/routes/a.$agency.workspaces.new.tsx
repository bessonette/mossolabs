import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { NameForm } from '@/components/name-form'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { useCreateWorkspace } from '@/hooks/useWorkspaces'
import { requireManager } from '@/lib/route-guards'

export const Route = createFileRoute('/a/$agency/workspaces/new')({
  loader: ({ context, params }) => requireManager(context.queryClient, params.agency),
  component: NewWorkspace,
})

function NewWorkspace() {
  const { agency } = Route.useParams()
  const create = useCreateWorkspace(agency)
  const navigate = useNavigate()
  const toList = () => navigate({ to: '/a/$agency', params: { agency } })
  return (
    <PageContainer width="form">
      <PageHeader
        eyebrow={
          <Link to="/a/$agency" params={{ agency }} className="inline-flex items-center gap-1 hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            Workspaces
          </Link>
        }
        title="New workspace"
        description="A workspace holds one client's templates."
      />
      <NameForm
        label="Workspace name"
        description="Usually the client's name. You can rename it later; its address stays the same."
        submitLabel="Create workspace"
        submitVariant="brand"
        error={create.error}
        isPending={create.isPending}
        onCancel={toList}
        onSubmit={(body) =>
          create.mutate(body, {
            onSuccess: (ws) => {
              toast.success(`Created “${ws.name}”`)
              void navigate({ to: '/a/$agency/w/$workspace', params: { agency, workspace: ws.slug } })
            },
          })
        }
      />
    </PageContainer>
  )
}
