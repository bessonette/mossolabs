import { Link, useLocation } from '@tanstack/react-router'
import { ArrowLeft, Blocks, BookOpen, Building2, CreditCard, FolderKanban, History, Image, Inbox, ListChecks, Mail, MailPlus, MessageSquare, Palette, Settings, Target, Timer, Type, Users, type LucideIcon } from 'lucide-react'
import { RoleBadge } from '@/components/status-badge'
import type { Agency } from '@/lib/api-client/types'
import { canManage, isOwner } from '@/lib/constants'
import { cn } from '@/lib/utils'

/** `who`: everyone, managers (owners and admins), or owners only. */
const WORK = [
  { section: '', to: '/a/$agency', label: 'Clients', icon: Building2, who: 'all' },
  { section: 'projects', to: '/a/$agency/projects', label: 'Projects', icon: FolderKanban, who: 'all' },
  { section: 'tasks', to: '/a/$agency/tasks', label: 'Tasks', icon: ListChecks, who: 'all' },
] as const
const ADMIN = [
  { section: 'members', to: '/a/$agency/members', label: 'Members', icon: Users, who: 'all' },
  { section: 'invites', to: '/a/$agency/invites', label: 'Invites', icon: MailPlus, who: 'managers' },
  { section: 'activity', to: '/a/$agency/activity', label: 'Activity', icon: History, who: 'managers' },
  { section: 'settings', to: '/a/$agency/settings', label: 'Settings', icon: Settings, who: 'managers' },
  { section: 'billing', to: '/a/$agency/billing', label: 'Billing', icon: CreditCard, who: 'owners' },
] as const
/**
 * A client's sections, grouped by what they are: how the client's work is run, what is built for
 * email and for the web, and what both share. The client's index page redirects to Projects. `also`:
 * paths under the client that count as that section (an email's editor, `/t/…`, is Emails).
 */
const CLIENT = [
  {
    label: 'Client',
    items: [
      { section: 'projects', to: '/a/$agency/w/$workspace/projects', label: 'Projects', icon: FolderKanban },
      { section: 'tasks', to: '/a/$agency/w/$workspace/tasks', label: 'Tasks', icon: ListChecks },
      { section: 'knowledge', to: '/a/$agency/w/$workspace/knowledge', label: 'Knowledge', icon: BookOpen },
    ],
  },
  {
    label: 'Email',
    items: [
      { section: 'emails', to: '/a/$agency/w/$workspace/emails', label: 'Emails', icon: Mail, also: ['t'] },
      { section: 'blocks', to: '/a/$agency/w/$workspace/blocks', label: 'Blocks', icon: Blocks },
      { section: 'images', to: '/a/$agency/w/$workspace/images', label: 'Images', icon: Image },
    ],
  },
  {
    label: 'Web',
    items: [
      { section: 'popups', to: '/a/$agency/w/$workspace/popups', label: 'Pop-ups', icon: MessageSquare },
      { section: 'signups', to: '/a/$agency/w/$workspace/signups', label: 'Sign-ups', icon: Inbox },
    ],
  },
  {
    label: 'Shared',
    items: [
      { section: 'styles', to: '/a/$agency/w/$workspace/styles', label: 'Styles', icon: Palette },
      { section: 'countdowns', to: '/a/$agency/w/$workspace/countdowns', label: 'Countdowns', icon: Timer },
      { section: 'goals', to: '/a/$agency/w/$workspace/goals', label: 'Goals', icon: Target },
      { section: 'fonts', to: '/a/$agency/w/$workspace/fonts', label: 'Fonts', icon: Type },
    ],
  },
] as const
/** Apart from the groups, at the bottom: owners and admins only. */
const CLIENT_SETTINGS = { section: 'settings', to: '/a/$agency/w/$workspace/settings', label: 'Settings', icon: Settings } as const

type Section = { section: string; also?: readonly string[] }
const CLIENT_SECTIONS: readonly Section[] = [...CLIENT.flatMap<Section>((g) => [...g.items]), CLIENT_SETTINGS]

const ITEM = cn(
  'flex shrink-0 items-center gap-2.5 border-l-2 border-transparent px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors',
  'hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
  'aria-[current=page]:border-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground',
  // A row of links under `lg`: the mark moves under the label.
  'max-lg:border-b-2 max-lg:border-l-0',
)
// The router would mark a link current on every page under it ("Emails" on all of a client's).
// What is current is worked out here, by section, and set as `aria-current`.
const EXACT = { exact: true } as const
const GROUP = 'flex gap-1 lg:flex-col lg:gap-0.5'
const LABEL = 'px-3 pb-1.5 font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase max-lg:hidden'

function Icon({ icon: Glyph }: { icon: LucideIcon }) {
  return <Glyph className="size-4 shrink-0" aria-hidden />
}

/** Which section of `base` the path is in ('' for its index page). */
const sectionOf = (pathname: string, base: string, sections: readonly Section[]) =>
  sections.find((s) =>
    [s.section, ...(s.also ?? [])].some((p) => p && (pathname === `${base}/${p}` || pathname.startsWith(`${base}/${p}/`))),
  )?.section ?? ''

export interface AgencySidebarProps {
  agency: Pick<Agency, 'name' | 'slug' | 'role'>
  /** The client you are in, if any: the sidebar then lists that client's sections instead of the agency's. */
  workspace?: string
  className?: string
}

/**
 * The one navigation of an agency's pages, beside the content from `lg` and a row above it below.
 * It shows the level you are at and only that: the agency's own pages (Clients, Projects, Tasks, then who
 * and how it is run), or, inside a client, that client's sections with a way back. Which agency
 * and which client is the top bar's business (ContextCrumbs).
 */
export function AgencySidebar({ agency, workspace, className }: AgencySidebarProps) {
  const { pathname } = useLocation()
  const base = `/a/${agency.slug}`
  const visible = { all: true, managers: canManage(agency.role), owners: isOwner(agency.role) }

  if (workspace) {
    const params = { agency: agency.slug, workspace }
    const current = sectionOf(pathname, `${base}/w/${workspace}`, CLIENT_SECTIONS)
    const item = (s: (typeof CLIENT)[number]['items'][number] | typeof CLIENT_SETTINGS) => (
      <Link key={s.section} to={s.to} params={params} activeOptions={EXACT} className={ITEM} aria-current={current === s.section ? 'page' : undefined}>
        <Icon icon={s.icon} />
        {s.label}
      </Link>
    )
    return (
      <nav aria-label="Client" className={cn('flex gap-1 overflow-x-auto lg:flex-col lg:gap-5 lg:overflow-visible', className)}>
        <Link to="/a/$agency" params={{ agency: agency.slug }} activeOptions={EXACT} className={cn(ITEM, 'text-foreground')}>
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          All clients
        </Link>
        {CLIENT.map((g) => (
          <div key={g.label} role="group" aria-label={g.label}>
            <p className={LABEL} aria-hidden>
              {g.label}
            </p>
            <div className={GROUP}>{g.items.map(item)}</div>
          </div>
        ))}
        {visible.managers && <div className={GROUP}>{item(CLIENT_SETTINGS)}</div>}
      </nav>
    )
  }

  const params = { agency: agency.slug }
  // Clients is the agency's index, and where a new client is made.
  const current = sectionOf(pathname, base, [...WORK, ...ADMIN])
  return (
    <nav aria-label="Agency" className={cn('flex gap-1 overflow-x-auto lg:flex-col lg:gap-6 lg:overflow-visible', className)}>
      <div className={GROUP}>
        {WORK.map((s) => (
          <Link key={s.section} to={s.to} params={params} activeOptions={EXACT} className={ITEM} aria-current={current === s.section ? 'page' : undefined}>
            <Icon icon={s.icon} />
            {s.label}
          </Link>
        ))}
      </div>
      <div>
        <p className={cn(LABEL, 'flex items-center gap-2')}>
          Agency
          <RoleBadge value={agency.role} />
        </p>
        <div className={GROUP}>
          {ADMIN.filter((s) => visible[s.who]).map((s) => (
            <Link key={s.section} to={s.to} params={params} activeOptions={EXACT} className={ITEM} aria-current={current === s.section ? 'page' : undefined}>
              <Icon icon={s.icon} />
              {s.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  )
}
