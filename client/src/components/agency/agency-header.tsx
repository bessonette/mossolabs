import { Link, useLocation } from '@tanstack/react-router'
import { PAGE_GUTTER } from '@/components/page-container'
import { RoleBadge } from '@/components/status-badge'
import type { Agency } from '@/lib/api-client/types'
import { canManage } from '@/lib/constants'
import { cn } from '@/lib/utils'

const SECTIONS = [
  { section: 'members', to: '/a/$agency/members', label: 'Members', managers: false },
  { section: 'invites', to: '/a/$agency/invites', label: 'Invites', managers: true },
  { section: 'activity', to: '/a/$agency/activity', label: 'Activity', managers: true },
  { section: 'settings', to: '/a/$agency/settings', label: 'Settings', managers: true },
] as const

const TAB = cn(
  '-mb-px border-b-2 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground',
  'focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
)
const ACTIVE = 'border-foreground font-medium text-foreground'

export interface AgencyHeaderProps {
  agency: Pick<Agency, 'name' | 'slug' | 'role'>
  className?: string
}

/**
 * The band under the top bar on every `/a/$agency` page: which agency you are in, your role there,
 * and its sections (Workspaces, Members; Invites, Activity and Settings for owners and admins).
 * Each page under it still has its own PageHeader h1.
 */
export function AgencyHeader({ agency, className }: AgencyHeaderProps) {
  const { pathname } = useLocation()
  const base = `/a/${agency.slug}`
  const current = SECTIONS.find((s) => pathname === `${base}/${s.section}` || pathname.startsWith(`${base}/${s.section}/`))?.section
  const params = { agency: agency.slug }
  const manager = canManage(agency.role)

  return (
    <div className={cn('border-b', className)}>
      <div className={cn(PAGE_GUTTER, 'pt-5')}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">Agency</span>
          <Link
            to="/a/$agency"
            params={params}
            className="text-lg font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {agency.name}
          </Link>
          <RoleBadge value={agency.role} />
        </div>
        <nav aria-label="Agency" className="mt-3 flex gap-1 overflow-x-auto">
          {/* Workspaces is the agency's index, so it is "active" on every page that isn't another section. */}
          <Link to="/a/$agency" params={params} className={cn(TAB, !current && ACTIVE)} aria-current={!current ? 'page' : undefined}>
            Workspaces
          </Link>
          {SECTIONS.filter((s) => !s.managers || manager).map((s) => (
            <Link
              key={s.section}
              to={s.to}
              params={params}
              className={cn(TAB, current === s.section && ACTIVE)}
              aria-current={current === s.section ? 'page' : undefined}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  )
}
