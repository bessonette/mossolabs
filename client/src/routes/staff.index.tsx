import { createFileRoute } from '@tanstack/react-router'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert } from '@/components/query-state'
import { CountTiles } from '@/components/staff/count-tiles'
import { StaffNav } from '@/components/staff/staff-nav'
import { useStaffOverview } from '@/hooks/useStaff'

export const Route = createFileRoute('/staff/')({
  component: StaffOverviewPage,
})

function StaffOverviewPage() {
  const { data, error } = useStaffOverview()
  return (
    <PageContainer>
      <PageHeader title="Staff" description="Users, staff access and sign-up invites across the whole installation." />
      <StaffNav />
      {error ? <ErrorAlert error={error} /> : <CountTiles overview={data} />}
    </PageContainer>
  )
}
