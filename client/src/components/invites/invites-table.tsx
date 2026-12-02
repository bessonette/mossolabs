import { CopyButton } from '@/components/copy-button'
import { InviteStatusBadge, RoleBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Invite } from '@/lib/api-client/types'
import { fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface InvitesTableProps {
  invites: readonly Invite[]
  /** Show the role each invite grants (an agency's invites; staff invites have none). */
  showRole?: boolean
  /** Revoke a pending invite; the page confirms first. */
  onRevoke: (invite: Invite) => void
  className?: string
}

/** Invites: who for, (role,) status, uses, expiry, creator, and (while pending) copy link + revoke. */
export function InvitesTable({ invites, showRole, onRevoke, className }: InvitesTableProps) {
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">For</TableHead>
            {showRole && <TableHead>Role</TableHead>}
            <TableHead>Status</TableHead>
            <TableHead className="hidden text-right md:table-cell">Uses</TableHead>
            <TableHead className="hidden lg:table-cell">Expires</TableHead>
            <TableHead className="hidden lg:table-cell">Created by</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invites.map((inv) => {
            const pending = inv.status === 'pending'
            return (
              <TableRow key={inv.id} data-invite-id={inv.id}>
                <TableCell className="pl-4">
                  {inv.email ?? <span className="text-muted-foreground">Anyone with the link</span>}
                </TableCell>
                {showRole && (
                  <TableCell>
                    <RoleBadge value={inv.role} />
                  </TableCell>
                )}
                <TableCell>
                  <InviteStatusBadge value={inv.status} />
                </TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">
                  {inv.uses} / {inv.max_uses}
                </TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{fmtDate(inv.expires_at)}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{inv.created_by?.name ?? '—'}</TableCell>
                <TableCell className="pr-4">
                  {pending && (
                    <div className="flex justify-end gap-2">
                      <CopyButton value={inv.url} label="Copy link" />
                      <Button variant="ghost" size="sm" onClick={() => onRevoke(inv)}>
                        Revoke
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
