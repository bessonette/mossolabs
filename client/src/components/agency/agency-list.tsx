import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { RoleBadge } from '@/components/status-badge'
import type { Agency } from '@/lib/api-client/types'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface AgencyListProps {
  agencies: readonly Agency[]
  className?: string
}

/** The agencies you belong to, one row each (name, your role, size), linking to the agency. */
export function AgencyList({ agencies, className }: AgencyListProps) {
  return (
    <ul className={cn('divide-y rounded-xl border', className)}>
      {agencies.map((a) => (
        <li key={a.id}>
          <Link
            to="/a/$agency"
            params={{ agency: a.slug }}
            className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium group-hover:underline group-hover:underline-offset-4">{a.name}</p>
              <p className="text-sm text-muted-foreground">
                {plural(a.members_count, 'member')} · {plural(a.workspaces_count, 'workspace')}
              </p>
            </div>
            <RoleBadge value={a.role} />
            <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
