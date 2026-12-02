import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { MailPlus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { CreateInviteDialog } from '@/components/invites/create-invite-dialog'
import { InvitesTable } from '@/components/invites/invites-table'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { useAgency } from '@/hooks/useAgencies'
import { useAgencyInvites, useCreateAgencyInvite, useRevokeAgencyInvite, type Invite } from '@/hooks/useAgencyInvites'
import { requireManager } from '@/lib/route-guards'

export const Route = createFileRoute('/a/$agency/invites')({
  loader: ({ context, params }) => requireManager(context.queryClient, params.agency),
  component: AgencyInvitesPage,
})

function AgencyInvitesPage() {
  const { agency: slug } = Route.useParams()
  const { data: agency } = useAgency(slug)
  const { data: invites, isPending, error } = useAgencyInvites(slug)
  const create = useCreateAgencyInvite(slug)
  const revoke = useRevokeAgencyInvite(slug)
  const [createOpen, setCreateOpen] = useState(false)
  const [revoking, setRevoking] = useState<Invite | null>(null)

  const openCreate = () => {
    create.reset()
    setCreateOpen(true)
  }
  const closeRevoke = () => {
    setRevoking(null)
    revoke.reset()
  }

  return (
    <PageContainer>
      <PageHeader
        title="Invites"
        description="Invite people to the agency. Create a link and send it yourself."
        actions={
          <Button variant="brand" onClick={openCreate} disabled={agency?.billing.can_write === false}>
            <Plus />
            New invite
          </Button>
        }
      />
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : invites.length === 0 ? (
        <EmptyState icon={MailPlus} title="No invites yet" description="Create one to bring someone into the agency." />
      ) : (
        <InvitesTable invites={invites} showRole onRevoke={setRevoking} />
      )}
      <CreateInviteDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        withRole
        description={`Whoever uses the link joins ${agency?.name ?? 'the agency'} with the role you pick. Someone who already has an account logs in and accepts it.`}
        error={create.error}
        isPending={create.isPending}
        created={create.data}
        onSubmit={(body) =>
          create.mutate({ ...body, role: body.role ?? 'member' }, { onSuccess: () => toast.success('Invite created') })
        }
      />
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(open) => !open && closeRevoke()}
        title="Revoke this invite?"
        description={`The link${revoking?.email ? ` for ${revoking.email}` : ''} stops working at once. People who already joined with it stay in the agency.`}
        confirmLabel="Revoke invite"
        variant="destructive"
        isPending={revoke.isPending}
        error={revoke.error}
        onConfirm={() =>
          revoking &&
          revoke.mutate(revoking.id, {
            onSuccess: () => {
              toast.success('Invite revoked')
              closeRevoke()
            },
          })
        }
      />
    </PageContainer>
  )
}
