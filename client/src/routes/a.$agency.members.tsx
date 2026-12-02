import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { MembersTable } from '@/components/agency/members-table'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { useAgency } from '@/hooks/useAgencies'
import { useUser } from '@/hooks/useAuth'
import { useMembers, useRemoveMember, useUpdateMemberRole, type Member } from '@/hooks/useMembers'
import { isApiError } from '@/lib/api'
import { AGENCY_ROLE_LABELS } from '@/lib/constants'
import { errorMessage } from '@/lib/errors'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/members')({
  component: MembersPage,
})

function MembersPage() {
  const { agency: slug } = Route.useParams()
  const navigate = useNavigate()
  const { data: agency } = useAgency(slug)
  const { data: me } = useUser()
  const { data: members, isPending, error } = useMembers(slug)
  const changeRole = useUpdateMemberRole(slug)
  const remove = useRemoveMember(slug)
  const [removing, setRemoving] = useState<Member | null>(null)
  const leaving = !!removing && removing.id === me?.id

  const closeRemove = () => {
    setRemoving(null)
    remove.reset()
  }

  return (
    <PageContainer>
      <PageHeader
        title="Members"
        description={members ? `${plural(members.length, 'person', 'people')} in ${agency?.name ?? 'this agency'}` : 'Everyone in the agency.'}
      />
      {isPending || !agency ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : (
        <MembersTable
          members={members}
          currentUserId={me?.id}
          myRole={agency.role}
          busyId={changeRole.isPending ? changeRole.variables?.userId : null}
          onRemove={setRemoving}
          onChangeRole={(member, role) =>
            changeRole.mutate(
              { userId: member.id, role },
              {
                onSuccess: (m) => toast.success(`${m.name} is now ${AGENCY_ROLE_LABELS[m.role].toLowerCase()}`),
                // 403 (only an owner changes owners) or 422 (the last owner): the server's words.
                onError: (e) => toast.error(isApiError(e) ? e.firstError : (errorMessage(e) ?? 'Could not change the role')),
              },
            )
          }
        />
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && closeRemove()}
        title={leaving ? `Leave ${agency?.name}?` : `Remove ${removing?.name}?`}
        description={
          leaving
            ? 'You lose access to the agency and its workspaces. To come back you need a new invite.'
            : 'They keep their account but lose access to the agency and its workspaces.'
        }
        confirmLabel={leaving ? 'Leave agency' : 'Remove member'}
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          removing &&
          remove.mutate(removing.id, {
            onSuccess: () => {
              if (leaving) {
                toast.success(`You left ${agency?.name}`)
                void navigate({ to: '/agencies' })
              } else {
                toast.success(`Removed ${removing.name}`)
              }
              closeRemove()
            },
          })
        }
      />
    </PageContainer>
  )
}
