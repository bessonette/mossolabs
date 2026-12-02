import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { GrantForm } from './grant-form'
import { GrantsList } from './grants-list'
import type { Grant, StaffAgency, StoreGrantBody } from '@/lib/api-client/types'
import { fmtDate } from '@/lib/format'

export interface GrantsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The agency, from the staff list (just its slug when the list doesn't hold it). */
  agency: Pick<StaffAgency, 'name' | 'slug'> & { billing?: StaffAgency['billing'] }
  grants?: readonly Grant[]
  isLoading?: boolean
  loadError?: unknown
  onGrant: (body: StoreGrantBody) => void
  isGranting?: boolean
  grantError?: unknown
  onRevoke: (grant: Grant) => void
}

/**
 * Staff: an agency's plan and limits. Where it stands now, its grants (newest first) with Revoke on
 * the active one, and a form for a new grant, which replaces the current one.
 */
export function GrantsDialog({
  open,
  onOpenChange,
  agency,
  grants,
  isLoading,
  loadError,
  onGrant,
  isGranting,
  grantError,
  onRevoke,
}: GrantsDialogProps) {
  const billing = agency.billing
  return (
    <Dialog open={open} onOpenChange={(o) => !isGranting && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Plan and limits: {agency.name}</DialogTitle>
          <DialogDescription>
            A grant puts the agency on a plan without Stripe or raises its limits. It wins over a subscription or the trial
            until it ends or you revoke it.
          </DialogDescription>
        </DialogHeader>
        {billing && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Now:</span>
            <StatusBadge kind="billing" value={billing.status} data-testid="grants-status" />
            <span>{billing.plan_name ?? 'No plan'}</span>
            {billing.ends_at && <span className="text-muted-foreground">until {fmtDate(billing.ends_at)}</span>}
          </div>
        )}
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">Grants</h3>
          {isLoading ? (
            <PageLoader />
          ) : loadError ? (
            <ErrorAlert error={loadError} />
          ) : !grants?.length ? (
            <EmptyState variant="plain" className="border" title="No grants yet" description="The agency pays through Stripe or is on its trial." />
          ) : (
            <GrantsList grants={grants} onRevoke={onRevoke} />
          )}
        </section>
        <Separator />
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">New grant</h3>
          {/* Fresh after each grant: the newest grant's id changes. */}
          <GrantForm key={grants?.[0]?.id ?? 'none'} onSubmit={onGrant} isPending={isGranting} error={grantError} />
        </section>
      </DialogContent>
    </Dialog>
  )
}
