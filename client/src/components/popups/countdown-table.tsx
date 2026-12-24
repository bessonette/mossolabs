import { useState } from 'react'
import { Mail, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Countdown } from '@/lib/api-client/types'
import { COUNTDOWN_AFTER_LABELS, countdownEnded, countdownSummary, usedByText } from '@/lib/live-elements'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface CountdownTableProps {
  countdowns: readonly Countdown[]
  onEdit: (countdown: Countdown) => void
  /** Open its email image (offered for a countdown to a deadline). */
  onEmail?: (countdown: Countdown) => void
  onDelete: (countdown: Countdown) => void
  /** For the "ended" check; when the table opened by default. */
  now?: number
  className?: string
}

/** A client's countdowns: name (opens it), when it ends, what it does then, the pop-ups that show it, its email opens. */
export function CountdownTable({ countdowns, onEdit, onEmail, onDelete, now, className }: CountdownTableProps) {
  const [opened] = useState(() => Date.now())
  const at = now ?? opened
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Runs</TableHead>
            <TableHead className="hidden md:table-cell">At zero</TableHead>
            <TableHead className="hidden lg:table-cell">Used in</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Email opens (30 days)</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {countdowns.map((c) => (
            <TableRow key={c.id}>
              <TableCell className="pl-4">
                <button type="button" onClick={() => onEdit(c)} className="text-left font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
                  {c.name}
                </button>
              </TableCell>
              <TableCell>
                <span className="flex flex-wrap items-center gap-2">
                  {countdownSummary(c, at)}
                  {countdownEnded(c, at) && <Badge variant="outline">Ended</Badge>}
                </span>
              </TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">{COUNTDOWN_AFTER_LABELS[c.after]}</TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell" title={c.used_by.map((u) => `${u.name}${u.live ? ' (live)' : ''}`).join(', ') || undefined}>
                {usedByText(c.used_by)}
              </TableCell>
              <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">
                {c.mode === 'deadline' ? fmtNum(c.opens_30d) : <span title="An evergreen countdown cannot be in an email">—</span>}
              </TableCell>
              <TableCell className="pr-4">
                <div className="flex justify-end gap-1">
                  {onEmail && c.mode === 'deadline' && (
                    <Button variant="ghost" size="icon-sm" onClick={() => onEmail(c)} aria-label={`Email image of ${c.name}`} title="Email image">
                      <Mail />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-sm" onClick={() => onDelete(c)} aria-label={`Delete ${c.name}`} title="Delete">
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
