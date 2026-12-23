import { Link } from '@tanstack/react-router'
import { Check, ChevronsUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

type Place = { slug: string; name: string }

export interface ContextCrumbsProps {
  /** The agency you are in. */
  agency: Place
  /** Every agency you belong to, to switch between. */
  agencies: readonly Place[]
  /** The client you are in, if any. */
  workspace?: Place
  /** The agency's clients you can open. */
  workspaces: readonly Place[]
  className?: string
}

function Trigger({ label, children, muted }: { label: string; children: React.ReactNode; muted?: boolean }) {
  return (
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="sm" aria-label={label} className={cn('max-w-56 min-w-0 shrink gap-1.5 px-2 font-medium', muted && 'font-normal text-muted-foreground')}>
        <span className="truncate">{children}</span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      </Button>
    </DropdownMenuTrigger>
  )
}

function Mark({ on }: { on: boolean }) {
  return <Check className={cn('size-4', !on && 'invisible')} aria-hidden />
}

/**
 * Where you are, in the top bar: the agency, then the client. Each is also the way to somewhere
 * else at the same level, so the page below needs one navigation only (AgencySidebar).
 */
export function ContextCrumbs({ agency, agencies, workspace, workspaces, className }: ContextCrumbsProps) {
  return (
    <nav aria-label="Where you are" className={cn('flex min-w-0 items-center gap-0.5', className)}>
      <DropdownMenu>
        <Trigger label={`Agency: ${agency.name}. Switch agency`}>{agency.name}</Trigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel className="font-mono text-[11px] font-normal tracking-[0.12em] text-muted-foreground uppercase">Agencies</DropdownMenuLabel>
          {agencies.map((a) => (
            <DropdownMenuItem key={a.slug} asChild>
              <Link to="/a/$agency" params={{ agency: a.slug }}>
                <Mark on={a.slug === agency.slug} />
                <span className="truncate">{a.name}</span>
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <span aria-hidden className="text-muted-foreground">
        /
      </span>
      <DropdownMenu>
        <Trigger label={workspace ? `Client: ${workspace.name}. Switch client` : 'Choose a client'} muted={!workspace}>
          {workspace?.name ?? 'All clients'}
        </Trigger>
        <DropdownMenuContent align="start" className="max-h-96 w-64 overflow-y-auto">
          <DropdownMenuLabel className="font-mono text-[11px] font-normal tracking-[0.12em] text-muted-foreground uppercase">Clients</DropdownMenuLabel>
          {workspaces.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">No clients yet.</p>}
          {workspaces.map((w) => (
            <DropdownMenuItem key={w.slug} asChild>
              <Link to="/a/$agency/w/$workspace" params={{ agency: agency.slug, workspace: w.slug }}>
                <Mark on={w.slug === workspace?.slug} />
                <span className="truncate">{w.name}</span>
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/a/$agency" params={{ agency: agency.slug }}>
              <Mark on={!workspace} />
              All clients
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  )
}
