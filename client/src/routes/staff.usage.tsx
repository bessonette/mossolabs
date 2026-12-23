import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Gauge } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { StaffNav } from '@/components/staff/staff-nav'
import { UsageInvoicesTable } from '@/components/staff/usage-invoices-table'
import { WaiveUsageDialog } from '@/components/staff/waive-usage-dialog'
import { NativeSelect } from '@/components/ui/native-select'
import { useDecideUsageInvoice, useStaffUsageInvoices, type UsageInvoice } from '@/hooks/useStaff'
import { fmtPeriod, fmtPrice } from '@/lib/billing'
import { USAGE_INVOICE_STATUSES } from '@/lib/constants'

const FILTERS = [
  { value: '', label: 'Waiting (held or failed)' },
  { value: 'invoiced', label: 'Invoiced' },
  { value: 'waived', label: 'Waived' },
]

export const Route = createFileRoute('/staff/usage')({
  validateSearch: z.object({ status: z.enum(USAGE_INVOICE_STATUSES).optional().catch(undefined) }),
  component: StaffUsagePage,
})

function StaffUsagePage() {
  const { status } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: invoices, isPending, error } = useStaffUsageInvoices(status)
  const decide = useDecideUsageInvoice()
  const [releasing, setReleasing] = useState<UsageInvoice | null>(null)
  const [waiving, setWaiving] = useState<UsageInvoice | null>(null)

  const close = () => {
    setReleasing(null)
    setWaiving(null)
    decide.reset()
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Staff"
        title="Overage"
        description="Months that went over their allowance. A month past 3× it, or one Stripe refused, waits here: invoice it or waive it."
      />
      <StaffNav />
      <div className="mb-4">
        <NativeSelect
          size="sm"
          aria-label="Show"
          className="w-60"
          value={status ?? ''}
          onChange={(e) => void navigate({ search: { status: (e.target.value || undefined) as UsageInvoice['status'] | undefined }, replace: true })}
          options={FILTERS}
        />
      </div>
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : invoices.length === 0 ? (
        <EmptyState icon={Gauge} title={status ? 'None' : 'Nothing waiting'} description={status ? 'No months with this status.' : 'Every month over its allowance has been invoiced or waived.'} />
      ) : (
        <UsageInvoicesTable
          invoices={invoices}
          onRelease={setReleasing}
          onWaive={setWaiving}
          pendingId={decide.isPending ? decide.variables?.id : null}
        />
      )}
      <ConfirmDialog
        open={!!releasing}
        onOpenChange={(open) => !open && close()}
        title={releasing?.status === 'failed' ? 'Try the invoice again?' : 'Invoice this overage?'}
        description={
          releasing
            ? `${releasing.agency?.name ?? 'The agency'} is invoiced ${fmtPrice(releasing.amount, releasing.currency)} for ${fmtPeriod(releasing.period)}, collected from their card.${releasing.status === 'failed' ? ' Check in Stripe first that the last attempt made no invoice.' : ''}`
            : undefined
        }
        confirmLabel="Invoice"
        isPending={decide.isPending}
        error={decide.error}
        onConfirm={() =>
          releasing &&
          decide.mutate(
            { id: releasing.id, action: 'release' },
            {
              onSuccess: (u) => {
                close()
                if (u.status === 'invoiced') toast.success(`Invoiced ${u.agency?.name ?? ''}`.trim())
                else toast.error(u.note ?? 'Stripe refused it.')
              },
            },
          )
        }
      />
      <WaiveUsageDialog
        invoice={waiving}
        onOpenChange={(open) => !open && close()}
        isPending={decide.isPending}
        error={decide.error}
        onWaive={(note) =>
          waiving &&
          decide.mutate(
            { id: waiving.id, action: 'waive', note },
            {
              onSuccess: () => {
                close()
                toast.success('Waived')
              },
            },
          )
        }
      />
    </PageContainer>
  )
}
