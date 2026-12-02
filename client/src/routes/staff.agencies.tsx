import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Search, SearchX } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { AgenciesTable } from '@/components/staff/agencies-table'
import { GrantsDialog } from '@/components/staff/grants-dialog'
import { StaffNav } from '@/components/staff/staff-nav'
import { Input } from '@/components/ui/input'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useCreateGrant, useRevokeGrant, useStaffAgencies, useStaffGrants, type Grant, type StaffAgency } from '@/hooks/useStaff'
import { PLAN_LABELS, type Plan } from '@/lib/constants'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/staff/agencies')({
  validateSearch: z.object({
    q: z.string().optional().catch(undefined),
    /** The agency (slug) whose plan and limits are open. */
    plan: z.string().optional().catch(undefined),
  }),
  component: StaffAgenciesPage,
})

function StaffAgenciesPage() {
  const { q = '', plan } = Route.useSearch()
  const navigate = Route.useNavigate()
  const debouncedQ = useDebouncedValue(q, 250)
  const { data: agencies, isPending, error, isPlaceholderData } = useStaffAgencies(debouncedQ)
  const openPlan = (slug: string | undefined) => navigate({ search: (s) => ({ ...s, plan: slug }), replace: true })

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Staff"
        title="Agencies"
        description={agencies ? `${plural(agencies.length, 'agency', 'agencies')}${q ? ' match' : ''}` : 'Every agency on the installation.'}
      />
      <StaffNav />
      <div role="search" className="relative mb-4 w-full sm:w-72">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => navigate({ search: (s) => ({ ...s, q: e.target.value || undefined }), replace: true })}
          placeholder="Search agency name…"
          aria-label="Search agencies"
          className="pl-8"
        />
      </div>
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : agencies.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={q ? 'No agencies match' : 'No agencies yet'}
          description={q ? 'Try another name.' : 'An agency is created when someone signs up with a staff invite.'}
        />
      ) : (
        <AgenciesTable agencies={agencies} stale={isPlaceholderData || q !== debouncedQ} onManagePlan={(a) => openPlan(a.slug)} />
      )}
      {plan && <PlanAndLimits slug={plan} agency={agencies?.find((a) => a.slug === plan)} onClose={() => openPlan(undefined)} />}
    </PageContainer>
  )
}

/** The grants dialog for one agency, with its revoke confirmation. */
function PlanAndLimits({ slug, agency, onClose }: { slug: string; agency?: StaffAgency; onClose: () => void }) {
  const grants = useStaffGrants(slug)
  const create = useCreateGrant(slug)
  const revoke = useRevokeGrant(slug)
  const [revoking, setRevoking] = useState<Grant | null>(null)
  const name = agency?.name ?? slug
  const closeRevoke = () => {
    setRevoking(null)
    revoke.reset()
  }
  return (
    <>
      <GrantsDialog
        open
        onOpenChange={(open) => !open && onClose()}
        agency={agency ?? { name, slug }}
        grants={grants.data}
        isLoading={grants.isPending}
        loadError={grants.error}
        onGrant={(body) => create.mutate(body, { onSuccess: () => toast.success(`Granted to ${name}`) })}
        isGranting={create.isPending}
        grantError={create.error}
        onRevoke={setRevoking}
      />
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(open) => !open && closeRevoke()}
        title="Revoke this grant?"
        description={`${revoking?.plan ? `${PLAN_LABELS[revoking.plan as Plan] ?? revoking.plan} for ${name}` : `The raised limits for ${name}`} stop at once. The agency falls back to its subscription, its trial, or read-only.`}
        confirmLabel="Revoke grant"
        variant="destructive"
        isPending={revoke.isPending}
        error={revoke.error}
        onConfirm={() =>
          revoking &&
          revoke.mutate(revoking.id, {
            onSuccess: () => {
              toast.success('Grant revoked')
              closeRevoke()
            },
          })
        }
      />
    </>
  )
}
