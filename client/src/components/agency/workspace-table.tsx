import { Link } from '@tanstack/react-router'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Workspace } from '@/lib/api-client/types'
import { EMPTY, fmtDate, plural } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface WorkspaceTableProps {
  /** The agency's slug, for the links. */
  agency: string
  workspaces: readonly Workspace[]
  className?: string
}

/** An agency's workspaces: name (links to the workspace), assigned members, created. */
export function WorkspaceTable({ agency, workspaces, className }: WorkspaceTableProps) {
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Assigned</TableHead>
            <TableHead className="hidden pr-4 text-right sm:table-cell">Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {workspaces.map((w) => (
            <TableRow key={w.id}>
              <TableCell className="pl-4">
                <Link
                  to="/a/$agency/w/$workspace"
                  params={{ agency, workspace: w.slug }}
                  className="font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {w.name}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums">
                {w.member_ids.length ? plural(w.member_ids.length, 'member') : EMPTY}
              </TableCell>
              <TableCell className="hidden pr-4 text-right text-muted-foreground tabular-nums sm:table-cell">
                {fmtDate(w.created_at)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
