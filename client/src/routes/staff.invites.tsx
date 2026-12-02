import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { MailPlus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { CreateInviteDialog } from '@/components/staff/create-invite-dialog'
import { InvitesTable } from '@/components/staff/invites-table'
import { StaffNav } from '@/components/staff/staff-nav'
import { Button } from '@/components/ui/button'
import { useCreateInvite, useRevokeInvite, useStaffInvites, type Invite } from '@/hooks/useStaff'

export const Route = createFileRoute('/staff/invites')({
  component: StaffInvitesPage,
})

function StaffInvitesPage() {
  const { data: invites, isPending, error } = useStaffInvites()
  const create = useCreateInvite()
  const revoke = useRevokeInvite()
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

  const newButton = (
    <Button onClick={openCreate}>
      <Plus />
      New invite
    </Button>
  )

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Staff"
        title="Invites"
        description="Sign-up is by invitation only. Create a link and send it yourself."
        actions={newButton}
      />
      <StaffNav />
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : invites.length === 0 ? (
        <EmptyState icon={MailPlus} title="No invites yet" description="Create one to let someone sign up." action={newButton} />
      ) : (
        <InvitesTable invites={invites} onRevoke={setRevoking} />
      )}
      <CreateInviteDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        error={create.error}
        isPending={create.isPending}
        created={create.data}
        onSubmit={(body) => create.mutate(body, { onSuccess: () => toast.success('Invite created') })}
      />
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(open) => !open && closeRevoke()}
        title="Revoke this invite?"
        description={`The link${revoking?.email ? ` for ${revoking.email}` : ''} stops working at once. People who already signed up with it keep their accounts.`}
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
