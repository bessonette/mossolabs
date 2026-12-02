import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceMembersForm } from '@/components/agency/workspace-members-form'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { NameForm } from '@/components/name-form'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useMembers } from '@/hooks/useMembers'
import { useDeleteWorkspace, useSyncWorkspaceMembers, useUpdateWorkspace, useWorkspace } from '@/hooks/useWorkspaces'
import { fmtDate } from '@/lib/format'
import { requireManager } from '@/lib/route-guards'

// Owners and admins: rename, assign members, delete. Members are sent back to the agency.
export const Route = createFileRoute('/a/$agency/w/$workspace/settings')({
  loader: ({ context, params }) => requireManager(context.queryClient, params.agency),
  component: WorkspaceSettings,
})

function WorkspaceSettings() {
  const { agency, workspace: slug } = Route.useParams()
  // Loaded by the layout, so this is the cached workspace.
  const { data: workspace } = useWorkspace(agency, slug)
  const navigate = useNavigate()
  const rename = useUpdateWorkspace(agency, slug)
  const assign = useSyncWorkspaceMembers(agency, slug)
  const remove = useDeleteWorkspace(agency)
  const members = useMembers(agency)
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (!workspace) return <PageLoader />

  return (
    <div className="flex max-w-3xl flex-col gap-6">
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
      <Card>
        <CardHeader>
          <CardTitle>Delete workspace</CardTitle>
          <CardDescription>
            Created {fmtDate(workspace.created_at)}. Deleting it removes its templates, blocks and styles for everyone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => setConfirmOpen(true)}>
            <Trash2 />
            Delete
          </Button>
        </CardContent>
      </Card>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open)
          if (!open) remove.reset()
        }}
        title="Delete this workspace?"
        description={`“${workspace.name}” and everything in it will be removed for everyone in the agency. This can't be undone.`}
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
    </div>
  )
}
