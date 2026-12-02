import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, LayoutTemplate, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceMembersForm } from '@/components/agency/workspace-members-form'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { NameForm } from '@/components/name-form'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAgency } from '@/hooks/useAgencies'
import { useMembers } from '@/hooks/useMembers'
import {
  useDeleteWorkspace,
  useSyncWorkspaceMembers,
  useUpdateWorkspace,
  useWorkspace,
  type Workspace,
} from '@/hooks/useWorkspaces'
import { isApiError } from '@/lib/api'
import { canManage } from '@/lib/constants'
import { fmtDate } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/w/$workspace')({
  component: WorkspacePage,
})

function WorkspacePage() {
  const { agency, workspace: slug } = Route.useParams()
  const { data: workspace, isPending, error } = useWorkspace(agency, slug)
  const { data: me } = useAgency(agency)
  const manager = canManage(me?.role)

  const backLink = (
    <Link to="/a/$agency" params={{ agency }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Workspaces
    </Link>
  )

  if (isPending) {
    return (
      <PageContainer width="wide">
        <PageLoader />
      </PageContainer>
    )
  }
  if (error) {
    const missing = isApiError(error) && error.status === 404
    return (
      <PageContainer width="wide">
        <PageHeader eyebrow={backLink} title={missing ? 'Workspace not found' : 'Workspace'} />
        <ErrorAlert error={error}>{missing ? 'It may have been deleted, or you are not assigned to it.' : undefined}</ErrorAlert>
      </PageContainer>
    )
  }

  return (
    <PageContainer width="wide">
      {manager ? <ManagerView agency={agency} workspace={workspace} backLink={backLink} /> : <Header workspace={workspace} backLink={backLink} />}
      {!manager && <Templates />}
    </PageContainer>
  )
}

function Header({ workspace, backLink, actions }: { workspace: Workspace; backLink: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <PageHeader
      eyebrow={backLink}
      title={workspace.name}
      description={`Created ${fmtDate(workspace.created_at)}`}
      actions={actions}
    />
  )
}

function Templates() {
  return (
    <EmptyState
      icon={LayoutTemplate}
      title="Templates are not built yet"
      description="This workspace will hold the client's email templates. That part of the app comes next."
    />
  )
}

/** Owners and admins: the same page plus rename, assign members and delete. */
function ManagerView({ agency, workspace, backLink }: { agency: string; workspace: Workspace; backLink: React.ReactNode }) {
  const navigate = useNavigate()
  const rename = useUpdateWorkspace(agency, workspace.slug)
  const assign = useSyncWorkspaceMembers(agency, workspace.slug)
  const remove = useDeleteWorkspace(agency)
  const members = useMembers(agency)
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <>
      <Header
        workspace={workspace}
        backLink={backLink}
        actions={
          <Button variant="outline" onClick={() => setConfirmOpen(true)}>
            <Trash2 />
            Delete
          </Button>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Templates />
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Name</CardTitle>
              <CardDescription>The address stays the same when you rename it.</CardDescription>
            </CardHeader>
            <CardContent>
              <NameForm
                key={workspace.name}
                label="Workspace name"
                defaultValue={workspace.name}
                submitLabel="Rename"
                error={rename.error}
                isPending={rename.isPending}
                onSubmit={(body) => rename.mutate(body, { onSuccess: (ws) => toast.success(`Renamed to “${ws.name}”`) })}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Members</CardTitle>
              <CardDescription>Members only see the workspaces they are assigned to. Owners and admins see all of them.</CardDescription>
            </CardHeader>
            <CardContent>
              {members.isPending ? (
                <PageLoader />
              ) : members.error ? (
                <ErrorAlert error={members.error} />
              ) : (
                <WorkspaceMembersForm
                  key={workspace.member_ids.join(',')}
                  members={members.data.filter((m) => m.role === 'member')}
                  assignedIds={workspace.member_ids}
                  error={assign.error}
                  isPending={assign.isPending}
                  onSubmit={(user_ids) => assign.mutate({ user_ids }, { onSuccess: () => toast.success('Members saved') })}
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open)
          if (!open) remove.reset()
        }}
        title="Delete this workspace?"
        description={`“${workspace.name}” will be removed for everyone in the agency. This can't be undone.`}
        confirmLabel="Delete workspace"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          remove.mutate(workspace.slug, {
            onSuccess: () => {
              toast.success(`Deleted “${workspace.name}”`)
              void navigate({ to: '/a/$agency', params: { agency } })
            },
          })
        }
      />
    </>
  )
}
