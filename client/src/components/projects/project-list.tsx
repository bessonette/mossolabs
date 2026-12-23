import { Link } from '@tanstack/react-router'
import { StatusBadge } from '@/components/status-badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { ProjectSummary } from '@/hooks/useProjects'
import { EMPTY } from '@/lib/format'
import { flagCounts, fmtDay, isPast } from '@/lib/projects'
import { cn } from '@/lib/utils'
import { ProgressMeter } from './progress-meter'

export interface ProjectListProps {
  /** The agency's slug, for the links. */
  agency: string
  projects: readonly ProjectSummary[]
  /** Group under a heading per client workspace (the agency-wide list). */
  groupByWorkspace?: boolean
  className?: string
}

/** Projects as a table: name and job number, status, due, owner, the two progress numbers, and flags. */
export function ProjectList({ agency, projects, groupByWorkspace, className }: ProjectListProps) {
  if (!groupByWorkspace) return <ProjectTable agency={agency} projects={projects} className={className} />
  const groups = new Map<string, { name: string; projects: ProjectSummary[] }>()
  for (const p of projects) {
    const g = groups.get(p.workspace.slug) ?? { name: p.workspace.name, projects: [] }
    g.projects.push(p)
    groups.set(p.workspace.slug, g)
  }
  const sorted = [...groups.entries()].sort(([, a], [, b]) => a.name.localeCompare(b.name))
  return (
    <div className={cn('flex flex-col gap-8', className)}>
      {sorted.map(([slug, g]) => (
        <section key={slug} aria-label={g.name}>
          <h2 className="mb-3 text-base font-semibold">
            <Link
              to="/a/$agency/w/$workspace/projects"
              params={{ agency, workspace: slug }}
              className="underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {g.name}
            </Link>
          </h2>
          <ProjectTable agency={agency} projects={g.projects} />
        </section>
      ))}
    </div>
  )
}

function ProjectTable({ agency, projects, className }: { agency: string; projects: readonly ProjectSummary[]; className?: string }) {
  return (
    <div className={cn('border', className)}>
      <Table className="xl:table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Project</TableHead>
            <TableHead className="xl:w-28">Status</TableHead>
            <TableHead className="hidden md:table-cell xl:w-32">Due</TableHead>
            <TableHead className="hidden min-[1440px]:table-cell min-[1440px]:w-40">Owner</TableHead>
            <TableHead className="w-56">Progress</TableHead>
            <TableHead className="hidden pr-4 sm:table-cell xl:w-56 min-[1440px]:w-72">Flags</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((p) => {
            const late = p.status !== 'completed' && isPast(p.due_on)
            const flags = flagCounts(p)
            return (
              <TableRow key={p.id}>
                <TableCell className="pl-4 whitespace-normal">
                  <Link
                    to="/a/$agency/w/$workspace/projects/$project"
                    params={{ agency, workspace: p.workspace.slug, project: String(p.id) }}
                    className="font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                  >
                    {p.name}
                  </Link>
                  {p.code && <div className="font-mono text-xs text-muted-foreground">{p.code}</div>}
                </TableCell>
                <TableCell>
                  <StatusBadge kind="project" value={p.status} />
                </TableCell>
                <TableCell className={cn('hidden tabular-nums md:table-cell', late ? 'text-destructive' : 'text-muted-foreground')}>
                  {fmtDay(p.due_on)}
                </TableCell>
                <TableCell className="hidden truncate text-muted-foreground min-[1440px]:table-cell">{p.owner?.name ?? EMPTY}</TableCell>
                <TableCell>
                  <ProgressMeter progress={p.progress} size="sm" />
                </TableCell>
                <TableCell className="hidden pr-4 whitespace-normal sm:table-cell">
                  {flags.length ? (
                    <ul aria-label="Flags" className="flex flex-wrap gap-1">
                      {flags.map(([f, n]) => (
                        <li key={f} className="flex items-center gap-1">
                          <StatusBadge kind="flag" value={f} />
                          {n > 1 && <span className="text-xs text-muted-foreground tabular-nums">×{n}</span>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-muted-foreground">{EMPTY}</span>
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
