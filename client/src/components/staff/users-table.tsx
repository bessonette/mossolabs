import { RoleBadge } from '@/components/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { StaffUser } from '@/lib/api-client/types'
import { fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface UsersTableProps {
  users: readonly StaffUser[]
  /** The signed-in staff member (marked "You"). */
  currentUserId?: number
  /** Grant (`true`) or revoke (`false`) staff; the page confirms first. */
  onToggleStaff: (user: StaffUser, isStaff: boolean) => void
  stale?: boolean
  className?: string
}

/** Every user: name + email, roles, staff flag with its toggle, joined date. */
export function UsersTable({ users, currentUserId, onToggleStaff, stale, className }: UsersTableProps) {
  return (
    <div className={cn('rounded-xl border', stale && 'opacity-60 transition-opacity', className)} aria-busy={stale}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">User</TableHead>
            <TableHead className="hidden sm:table-cell">Roles</TableHead>
            <TableHead>Staff</TableHead>
            <TableHead className="hidden md:table-cell">Joined</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((u) => {
            const isMe = u.id === currentUserId
            return (
              <TableRow key={u.id}>
                <TableCell className="pl-4">
                  <p className="font-medium">
                    {u.name}
                    {isMe && <span className="ml-2 text-xs font-normal text-muted-foreground">(you)</span>}
                  </p>
                  <p className="text-sm text-muted-foreground">{u.email}</p>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.length ? u.roles.map((r) => <RoleBadge key={r} value={r} />) : <span className="text-muted-foreground">—</span>}
                  </div>
                </TableCell>
                <TableCell>{u.is_staff ? <Badge>Staff</Badge> : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{fmtDate(u.created_at)}</TableCell>
                <TableCell className="pr-4 text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onToggleStaff(u, !u.is_staff)}
                    aria-label={`${u.is_staff ? 'Remove staff access from' : 'Make staff:'} ${u.name}`}
                  >
                    {u.is_staff ? 'Remove staff' : 'Make staff'}
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
