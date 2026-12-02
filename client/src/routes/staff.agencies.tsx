import { createFileRoute } from '@tanstack/react-router'
import { Search, SearchX } from 'lucide-react'
import { z } from 'zod'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { AgenciesTable } from '@/components/staff/agencies-table'
import { StaffNav } from '@/components/staff/staff-nav'
import { Input } from '@/components/ui/input'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useStaffAgencies } from '@/hooks/useStaff'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/staff/agencies')({
  validateSearch: z.object({ q: z.string().optional().catch(undefined) }),
  component: StaffAgenciesPage,
})

function StaffAgenciesPage() {
  const { q = '' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const debouncedQ = useDebouncedValue(q, 250)
  const { data: agencies, isPending, error, isPlaceholderData } = useStaffAgencies(debouncedQ)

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
          onChange={(e) => navigate({ search: { q: e.target.value || undefined }, replace: true })}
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
        <AgenciesTable agencies={agencies} stale={isPlaceholderData || q !== debouncedQ} />
      )}
    </PageContainer>
  )
}
