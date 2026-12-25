import { Link2, Mail, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Goal } from '@/lib/api-client/types'
import { goalPercent } from '@/lib/embed/live'
import { goalSummary, usedByText } from '@/lib/live-elements'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface GoalTableProps {
  goals: readonly Goal[]
  onEdit: (goal: Goal) => void
  /** Opens its email image. */
  onEmail?: (goal: Goal) => void
  /** Opens its update links (the client changes its numbers without an account). */
  onLinks?: (goal: Goal) => void
  onDelete: (goal: Goal) => void
  className?: string
}

/** A client's goals: name (opens it to update the number), how far along, the pop-ups that show it, opens in emails. */
export function GoalTable({ goals, onEdit, onEmail, onLinks, onDelete, className }: GoalTableProps) {
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Progress</TableHead>
            <TableHead className="hidden lg:table-cell">Used in</TableHead>
            <TableHead className="hidden text-right sm:table-cell" title="Opens of its image in emails, last 30 days">
              Email opens
            </TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {goals.map((g) => (
            <TableRow key={g.id}>
              <TableCell className="pl-4">
                <button type="button" onClick={() => onEdit(g)} className="text-left font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
                  {g.name}
                </button>
              </TableCell>
              <TableCell>
                <div className="flex min-w-48 flex-col gap-1.5">
                  <div
                    role="meter"
                    aria-label={`${g.name}: progress`}
                    aria-valuemin={0}
                    aria-valuemax={g.target}
                    aria-valuenow={Math.min(g.current, g.target)}
                    aria-valuetext={goalSummary(g)}
                    className="h-1.5 w-full max-w-64 overflow-hidden bg-muted"
                  >
                    <div className="h-full bg-foreground" style={{ width: `${goalPercent(g) * 100}%` }} />
                  </div>
                  <span className="text-sm tabular-nums">{goalSummary(g)}</span>
                </div>
              </TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell" title={g.used_by.map((u) => `${u.name}${u.live ? ' (live)' : ''}`).join(', ') || undefined}>
                {usedByText(g.used_by)}
              </TableCell>
              <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{fmtNum(g.opens_30d)}</TableCell>
              <TableCell className="pr-4">
                <div className="flex justify-end gap-1">
                  {onLinks && (
                    <Button variant="ghost" size="icon-sm" onClick={() => onLinks(g)} aria-label={`Update links for ${g.name}`} title="Update links">
                      <Link2 />
                    </Button>
                  )}
                  {onEmail && (
                    <Button variant="ghost" size="icon-sm" onClick={() => onEmail(g)} aria-label={`Email image of ${g.name}`} title="Email image">
                      <Mail />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-sm" onClick={() => onDelete(g)} aria-label={`Delete ${g.name}`} title="Delete">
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
