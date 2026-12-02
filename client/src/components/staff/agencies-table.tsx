import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { StaffAgency } from '@/lib/api-client/types'
import { EMPTY, fmtDate, fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface AgenciesTableProps {
  agencies: readonly StaffAgency[]
  /** Dim the rows while a new search loads (the old rows stay on screen). */
  stale?: boolean
  className?: string
}

/** Every agency, for staff: name + slug, owners, members, workspaces, created. Nothing of its content. */
export function AgenciesTable({ agencies, stale, className }: AgenciesTableProps) {
  return (
    <div className={cn('rounded-xl border', stale && 'opacity-60 transition-opacity', className)} aria-busy={stale}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Agency</TableHead>
            <TableHead className="hidden sm:table-cell">Owners</TableHead>
            <TableHead className="text-right">Members</TableHead>
            <TableHead className="text-right">Workspaces</TableHead>
            <TableHead className="hidden pr-4 text-right md:table-cell">Created</TableHead>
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
              <TableCell className="text-right tabular-nums">{fmtNum(a.members_count)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(a.workspaces_count)}</TableCell>
              <TableCell className="hidden pr-4 text-right text-muted-foreground md:table-cell">{fmtDate(a.created_at)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
