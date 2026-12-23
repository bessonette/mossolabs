import { Check, X } from 'lucide-react'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { UsageInvoice } from '@/lib/api-client/types'
import { fmtPeriod, fmtPrice } from '@/lib/billing'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface UsageInvoicesTableProps {
  invoices: readonly UsageInvoice[]
  /** Offered on held and failed months. */
  onRelease: (invoice: UsageInvoice) => void
  onWaive: (invoice: UsageInvoice) => void
  /** The row whose decision is being sent. */
  pendingId?: number | null
  className?: string
}

/** Months over their allowance, for staff: the numbers, why it stopped (`note`), and Release / Waive. */
export function UsageInvoicesTable({ invoices, onRelease, onWaive, pendingId, className }: UsageInvoicesTableProps) {
  return (
    <div className={cn('border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Agency</TableHead>
            <TableHead>Month</TableHead>
            <TableHead className="text-right">Used</TableHead>
            <TableHead className="text-right">Included</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((u) => {
            const open = u.status === 'held' || u.status === 'failed'
            return (
              <TableRow key={u.id} className="align-top">
                <TableCell className="pl-4 font-medium">{u.agency?.name ?? '—'}</TableCell>
                <TableCell className="whitespace-nowrap">{fmtPeriod(u.period)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtNum(u.used)}</TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">{fmtNum(u.included)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtPrice(u.amount, u.currency)}</TableCell>
                <TableCell className="max-w-72 whitespace-normal">
                  <StatusBadge kind="usageInvoice" value={u.status} />
                  {u.note && <p className="mt-1 text-sm text-muted-foreground">{u.note}</p>}
                  {u.decided_by && <p className="mt-1 text-xs text-muted-foreground">By {u.decided_by.name}</p>}
                </TableCell>
                <TableCell className="pr-4">
                  {open && (
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => onWaive(u)} disabled={pendingId === u.id}>
                        <X />
                        Waive
                      </Button>
                      <Button size="sm" onClick={() => onRelease(u)} disabled={pendingId === u.id} title={u.status === 'failed' ? 'Check Stripe first: it may have made the invoice.' : undefined}>
                        <Check />
                        {u.status === 'failed' ? 'Try again' : 'Invoice'}
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
