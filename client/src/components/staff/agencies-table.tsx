import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { StaffAgency } from '@/lib/api-client/types'
import { EMPTY, fmtDate, fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface AgenciesTableProps {
  agencies: readonly StaffAgency[]
  /** Dim the rows while a new search loads (the old rows stay on screen). */
  stale?: boolean
  /** Open an agency's plan and limits (its staff grants). No button without it. */
  onManagePlan?: (agency: StaffAgency) => void
  className?: string
}

/** Every agency, for staff: name + slug, owners, plan, members, workspaces, created. Nothing of its content. */
export function AgenciesTable({ agencies, stale, onManagePlan, className }: AgenciesTableProps) {
  return (
    <div className={cn('rounded-xl border', stale && 'opacity-60 transition-opacity', className)} aria-busy={stale}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Agency</TableHead>
            <TableHead className="hidden sm:table-cell">Owners</TableHead>
            <TableHead>Plan</TableHead>
            <TableHead className="text-right">Members</TableHead>
            <TableHead className="text-right">Workspaces</TableHead>
            <TableHead className={cn('hidden text-right md:table-cell', !onManagePlan && 'pr-4')}>Created</TableHead>
            {onManagePlan && (
              <TableHead className="pr-4">
                <span className="sr-only">Actions</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {agencies.map((a) => (
            <TableRow key={a.id}>
              <TableCell className="pl-4">
                <p className="font-medium">{a.name}</p>
                <p className="font-mono text-xs text-muted-foreground">{a.slug}</p>
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                {a.owners.length ? (
                  <ul className="flex flex-col gap-0.5">
                    {a.owners.map((o) => (
                      <li key={o.id} className="text-sm">
                        {o.name} <span className="text-muted-foreground">{o.email}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-muted-foreground">{EMPTY}</span>
                )}
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge kind="billing" value={a.billing.status} />
                  <span className="text-sm text-muted-foreground">
                    {a.billing.plan_name ?? 'No plan'}
                    {a.billing.ends_at && `, until ${fmtDate(a.billing.ends_at)}`}
                  </span>
                </div>
              </TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(a.members_count)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(a.workspaces_count)}</TableCell>
              <TableCell className={cn('hidden text-right text-muted-foreground md:table-cell', !onManagePlan && 'pr-4')}>
                {fmtDate(a.created_at)}
              </TableCell>
              {onManagePlan && (
                <TableCell className="pr-4 text-right">
                  <Button variant="outline" size="sm" onClick={() => onManagePlan(a)} aria-label={`Plan and limits for ${a.name}`}>
                    Plan and limits
                  </Button>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
