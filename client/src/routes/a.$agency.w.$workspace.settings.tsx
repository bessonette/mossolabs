import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceMembersForm } from '@/components/agency/workspace-members-form'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { NameForm } from '@/components/name-form'
import { TurnstileForm } from '@/components/popups/turnstile-form'
import { WebsiteForm } from '@/components/popups/website-form'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useMembers } from '@/hooks/useMembers'
import { useDeleteWorkspace, useRemoveTurnstile, useSetTurnstile, useSyncWorkspaceMembers, useUpdateWorkspace, useWorkspace } from '@/hooks/useWorkspaces'
import { EMBED_URL } from '@/lib/api'
import { fmtDate } from '@/lib/format'
import { requireManager } from '@/lib/route-guards'

// Owners and admins: rename, assign members, the website pop-ups load on, its spam check, delete. Members are sent back to the agency.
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
  const website = useUpdateWorkspace(agency, slug)
  const setTurnstile = useSetTurnstile(agency, slug)
  const removeTurnstile = useRemoveTurnstile(agency, slug)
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
            label="Client name"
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
          <CardDescription>Members only see the clients they are assigned to. Owners and admins see all of them.</CardDescription>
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
          <CardTitle>Website</CardTitle>
          <CardDescription>Where this client’s pop-ups and bars appear. Publishing needs at least one domain.</CardDescription>
        </CardHeader>
        <CardContent>
          <WebsiteForm
            key={workspace.embed_domains.join(',')}
            embedKey={workspace.embed_key}
            embedUrl={EMBED_URL}
            domains={workspace.embed_domains}
            error={website.error}
            isPending={website.isPending}
            onSubmit={(body) => website.mutate(body, { onSuccess: () => toast.success('Domains saved') })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Spam check</CardTitle>
          <CardDescription>Optional: Cloudflare Turnstile on this client’s sign-up forms, with the client’s own Cloudflare widget.</CardDescription>
        </CardHeader>
        <CardContent>
          <TurnstileForm
            key={`${workspace.turnstile_site_key ?? 'off'}-${workspace.updated_at}`}
            siteKey={workspace.turnstile_site_key}
            error={setTurnstile.error ?? removeTurnstile.error}
            isPending={setTurnstile.isPending}
            isRemoving={removeTurnstile.isPending}
            onSubmit={(body) => {
              removeTurnstile.reset()
              setTurnstile.mutate(body, { onSuccess: () => toast.success('Turnstile is on for this client’s sign-up forms') })
            }}
            onRemove={() => {
              setTurnstile.reset()
              removeTurnstile.mutate(undefined, { onSuccess: () => toast.success('Turnstile is off') })
            }}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Delete client</CardTitle>
          <CardDescription>
            Created {fmtDate(workspace.created_at)}. Deleting it removes its emails, pop-ups, blocks and styles for everyone, and takes its pop-ups off its site.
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
        title="Delete this client?"
        description={`“${workspace.name}” and everything in it will be removed for everyone in the agency. This can't be undone.`}
        confirmLabel="Delete client"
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
