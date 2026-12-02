import { Link, useLocation } from '@tanstack/react-router'
import { cn } from '@/lib/utils'

const SECTIONS = [
  { section: 'blocks', to: '/a/$agency/w/$workspace/blocks', label: 'Blocks', managers: false },
  { section: 'images', to: '/a/$agency/w/$workspace/images', label: 'Images', managers: false },
  { section: 'styles', to: '/a/$agency/w/$workspace/styles', label: 'Styles', managers: false },
  { section: 'settings', to: '/a/$agency/w/$workspace/settings', label: 'Settings', managers: true },
] as const

// The same tabs as AgencyHeader's.
const TAB = cn(
  '-mb-px border-b-2 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground',
  'focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
)
const ACTIVE = 'border-foreground font-medium text-foreground'

export interface WorkspaceNavProps {
  agency: string
  workspace: string
  /** Owners and admins also get Settings (rename, members, delete). */
  manager: boolean
  className?: string
}

/** A workspace's sections: Templates (its index), Blocks, Images, Styles, and Settings for managers. */
export function WorkspaceNav({ agency, workspace, manager, className }: WorkspaceNavProps) {
  const { pathname } = useLocation()
  const base = `/a/${agency}/w/${workspace}`
  const current = SECTIONS.find((s) => pathname === `${base}/${s.section}` || pathname.startsWith(`${base}/${s.section}/`))?.section
  const params = { agency, workspace }
  return (
    <nav aria-label="Workspace" className={cn('mb-6 flex gap-1 overflow-x-auto border-b', className)}>
      <Link
        to="/a/$agency/w/$workspace"
        params={params}
        className={cn(TAB, !current && ACTIVE)}
        aria-current={!current ? 'page' : undefined}
      >
        Templates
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
  )
}
