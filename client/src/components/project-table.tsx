import { Link } from '@tanstack/react-router'
import { ProjectStatusBadge } from '@/components/status-badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Project } from '@/lib/api-client/types'
import { fmtDate, fmtRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface ProjectTableProps {
  projects: readonly Project[]
  /** Dim the rows while a new filter loads (the old rows stay on screen). */
  stale?: boolean
  className?: string
}

/** Projects as a table: name (links to the detail page) + description, status, owner, updated. */
export function ProjectTable({ projects, stale, className }: ProjectTableProps) {
  return (
    <div className={cn('rounded-xl border', stale && 'opacity-60 transition-opacity', className)} aria-busy={stale}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden sm:table-cell">Owner</TableHead>
            <TableHead className="hidden pr-4 text-right md:table-cell">Updated</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="max-w-0 pl-4 whitespace-normal sm:w-1/2">
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: String(p.id) }}
                  className="font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {p.name}
                </Link>
                {p.description && <p className="truncate text-sm text-muted-foreground">{p.description}</p>}
              </TableCell>
              <TableCell>
                <ProjectStatusBadge value={p.status} />
              </TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">{p.owner.name}</TableCell>
              <TableCell className="hidden pr-4 text-right text-muted-foreground tabular-nums md:table-cell">
                <time dateTime={p.updated_at} title={fmtDate(p.updated_at, { time: true })}>
                  {fmtRelative(p.updated_at)}
                </time>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
