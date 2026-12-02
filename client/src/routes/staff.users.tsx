import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Search, SearchX } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { StaffNav } from '@/components/staff/staff-nav'
import { UsersTable } from '@/components/staff/users-table'
import { Input } from '@/components/ui/input'
import { useUser } from '@/hooks/useAuth'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useSetStaff, useStaffUsers, type StaffUser } from '@/hooks/useStaff'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/staff/users')({
  validateSearch: z.object({ q: z.string().optional().catch(undefined) }),
  component: StaffUsersPage,
})

function StaffUsersPage() {
  const { q = '' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const debouncedQ = useDebouncedValue(q, 250)
  const { data: users, isPending, error, isPlaceholderData } = useStaffUsers(debouncedQ)
  const { data: me } = useUser()
  const setStaff = useSetStaff()
  const [pending, setPending] = useState<{ user: StaffUser; isStaff: boolean } | null>(null)

  const close = () => {
    setPending(null)
    setStaff.reset()
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Staff"
        title="Users"
        description={users ? plural(users.length, 'user') : 'Everyone with an account.'}
      />
      <StaffNav />
      <div role="search" className="relative mb-4 w-full sm:w-72">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => navigate({ search: { q: e.target.value || undefined }, replace: true })}
          placeholder="Search name or email…"
          aria-label="Search users"
          className="pl-8"
        />
      </div>
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : users.length === 0 ? (
        <EmptyState icon={SearchX} title="No users match" description="Try another name or email." />
      ) : (
        <UsersTable
          users={users}
          currentUserId={me?.id}
          stale={isPlaceholderData || q !== debouncedQ}
          onToggleStaff={(user, isStaff) => setPending({ user, isStaff })}
        />
      )}
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(open) => !open && close()}
        title={pending?.isStaff ? `Make ${pending.user.name} staff?` : `Remove staff access from ${pending?.user.name}?`}
        description={
          pending?.isStaff
            ? 'Staff can see every user and agency, grant staff access and create invites for new agencies. It is logged.'
            : 'They keep their account and agencies but lose the staff pages. It is logged.'
        }
        confirmLabel={pending?.isStaff ? 'Make staff' : 'Remove staff'}
        variant={pending?.isStaff ? 'default' : 'destructive'}
        isPending={setStaff.isPending}
        error={setStaff.error}
        onConfirm={() => {
          if (!pending) return
          setStaff.mutate(
            { id: pending.user.id, is_staff: pending.isStaff },
            {
              onSuccess: (u) => {
                toast.success(u.is_staff ? `${u.name} is now staff` : `${u.name} is no longer staff`)
                close()
              },
            },
          )
        }}
      />
    </PageContainer>
  )
}
