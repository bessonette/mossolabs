import { Link } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { PopupSummary } from '@/lib/api-client/types'
import { fmtNum, fmtRelative } from '@/lib/format'
import { clickRate } from '@/lib/popups/publishing'
import { cn } from '@/lib/utils'

export interface PopupTableProps {
  agency: string
  workspace: string
  popups: readonly PopupSummary[]
  onDelete: (popup: Pick<PopupSummary, 'id' | 'name'>) => void
  className?: string
}

/** A client's pop-ups and bars: name (opens the editor), kind, status, the last 30 days on the site, last edited. */
export function PopupTable({ agency, workspace, popups, onDelete, className }: PopupTableProps) {
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Kind</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden text-right lg:table-cell" title="On the client’s site, last 30 days">Views (30 days)</TableHead>
            <TableHead className="hidden text-right lg:table-cell">Clicks</TableHead>
            <TableHead className="hidden md:table-cell">Edited</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {popups.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="pl-4">
                <Link
                  to="/a/$agency/w/$workspace/popups/$popup"
                  params={{ agency, workspace, popup: String(p.id) }}
                  className="font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {p.name}
                </Link>
              </TableCell>
              <TableCell>
                <StatusBadge kind="popupKind" value={p.kind} />
              </TableCell>
              <TableCell>
                <StatusBadge kind="popup" value={p.status} />
              </TableCell>
              <TableCell className="hidden text-right tabular-nums lg:table-cell">{p.published_at ? fmtNum(p.views_30d) : <span className="text-muted-foreground">—</span>}</TableCell>
              <TableCell className="hidden text-right tabular-nums lg:table-cell">
                {p.published_at ? (
                  <>
                    {fmtNum(p.clicks_30d)} <span className="text-muted-foreground">· {clickRate(p.views_30d, p.clicks_30d)}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">{fmtRelative(p.updated_at)}</TableCell>
              <TableCell className="pr-4">
                <div className="flex justify-end">
                  <Button variant="ghost" size="icon-sm" onClick={() => onDelete(p)} aria-label={`Delete ${p.name}`} title="Delete">
                    <Trash2 />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
