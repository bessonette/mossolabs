import { RoleBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { AgencyRole, Member } from '@/lib/api-client/types'
import { AGENCY_ROLES, AGENCY_ROLE_LABELS, canManage, toOptions } from '@/lib/constants'
import { fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface MembersTableProps {
  members: readonly Member[]
  /** The signed-in user: their row says "(you)" and offers Leave instead of Remove. */
  currentUserId?: number
  /** The signed-in user's role here: owners and admins get the role select and Remove. */
  myRole: AgencyRole
  onChangeRole: (member: Member, role: AgencyRole) => void
  /** Remove someone else, or (your own row) leave the agency. The page confirms first. */
  onRemove: (member: Member) => void
  /** The member whose change is in flight: their controls are disabled. */
  busyId?: number | null
  className?: string
}

/**
 * Who is in the agency: name + email, role, joined. Managers change roles inline and remove
 * people; everyone can leave. The server has the last word on owners (only an owner changes them,
 * and the last owner can't go), so the page shows its 403/422 rather than this table guessing.
 */
export function MembersTable({ members, currentUserId, myRole, onChangeRole, onRemove, busyId, className }: MembersTableProps) {
  const manager = canManage(myRole)
  // Only owners can make owners; a non-owner still sees "Owner" on an owner's row (it is their value).
  const optionsFor = (m: Member) =>
    toOptions(
      AGENCY_ROLES.filter((r) => r !== 'owner' || myRole === 'owner' || m.role === 'owner'),
      AGENCY_ROLE_LABELS,
    )

  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Role</TableHead>
            <TableHead className="hidden md:table-cell">Joined</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((m) => {
            const isMe = m.id === currentUserId
            const busy = busyId === m.id
            return (
              <TableRow key={m.id} data-member-id={m.id}>
                <TableCell className="pl-4">
                  <p className="font-medium">
                    {m.name}
                    {isMe && <span className="ml-2 text-xs font-normal text-muted-foreground">(you)</span>}
                  </p>
                  <p className="text-sm text-muted-foreground">{m.email}</p>
                </TableCell>
                <TableCell>
                  {manager ? (
                    <NativeSelect
                      size="sm"
                      className="w-32"
                      aria-label={`Role of ${m.name}`}
                      value={m.role}
                      disabled={busy}
                      options={optionsFor(m)}
                      onChange={(e) => onChangeRole(m, e.target.value as AgencyRole)}
                    />
                  ) : (
                    <RoleBadge value={m.role} />
                  )}
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{fmtDate(m.joined_at)}</TableCell>
                <TableCell className="pr-4 text-right">
                  {(isMe || manager) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => onRemove(m)}
                      aria-label={isMe ? 'Leave the agency' : `Remove ${m.name}`}
                    >
                      {isMe ? 'Leave' : 'Remove'}
                    </Button>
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
