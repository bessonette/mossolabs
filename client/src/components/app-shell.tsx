import { Link, useLocation, type LinkProps } from '@tanstack/react-router'
import { Logo, LogoSymbol } from '@/components/logo'
import { PAGE_GUTTER } from '@/components/page-container'
import { SiteFooter } from '@/components/site-footer'
import { ThemeToggle } from '@/components/theme-toggle'
import { cn } from '@/lib/utils'

export interface NavItem {
  to: LinkProps['to']
  label: string
  /** Active only on an exact match (default: exact for "/", prefix for everything else). */
  exact?: boolean
  /** Also active under these path prefixes, e.g. `['/a/']` for "Agencies" (each agency lives at /a/{slug}). */
  alsoActiveOn?: readonly string[]
}

/** Top-bar links. The active one (TanStack sets `data-status="active"`) is foreground + medium. */
export function AppNav({ items, className }: { items: readonly NavItem[]; className?: string }) {
  const { pathname } = useLocation()
  return (
    <nav aria-label="Main" className={cn('flex min-w-0 items-center gap-1 overflow-x-auto', className)}>
      {items.map((item) => (
        <Link
          key={String(item.to)}
          to={item.to}
          activeOptions={{ exact: item.exact ?? item.to === '/' }}
          data-also-active={item.alsoActiveOn?.some((p) => pathname.startsWith(p)) || undefined}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
            'focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
            'data-[status=active]:font-medium data-[status=active]:text-foreground',
            'data-also-active:font-medium data-also-active:text-foreground',
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}

export interface TopBarProps {
  /** Main navigation, usually `<AppNav items={…} />`. */
  nav?: React.ReactNode
  /** Right side, before the theme toggle: the account menu, or a "Log in" link for guests. */
  account?: React.ReactNode
  className?: string
}

/** Sticky 56px top bar: logo (home link; symbol only on narrow screens), nav, then account slot + theme toggle on the right. */
export function TopBar({ nav, account, className }: TopBarProps) {
  return (
    <header className={cn('sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80', className)}>
      <div className={cn(PAGE_GUTTER, 'flex h-14 items-center gap-4')}>
        <Link
          to="/"
          aria-label="Mosso Labs, home"
          className="flex shrink-0 items-center focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Logo size={32} className="hidden sm:inline-flex" />
          <LogoSymbol size={32} className="sm:hidden" />
        </Link>
        <div className="min-w-0 flex-1">{nav}</div>
        <div className="flex shrink-0 items-center gap-2">
          {account}
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}

export interface AppShellProps extends TopBarProps {
  children: React.ReactNode
  /** Hide the footer (e.g. a full-height editor). */
  footer?: boolean
  /**
   * Exactly the viewport's height from `lg` up, with <main> a flex column, so a page can fill what
   * is under the top bar (`lg:flex-1 lg:min-h-0`) and scroll inside its own panes: the editors.
   */
  fullHeight?: boolean
}

/**
 * The page frame every route renders inside (routes/__root.tsx): top bar, <main>, footer.
 * Pages put their content in a PageContainer; centred single-task pages use AuthCard.
 */
export function AppShell({ nav, account, footer = true, fullHeight, children, className }: AppShellProps) {
  return (
    <div className={cn('flex min-h-svh flex-col', fullHeight && 'lg:h-svh')}>
      <TopBar nav={nav} account={account} className={className} />
      <main id="main" className={cn('flex-1', fullHeight && 'lg:flex lg:min-h-0 lg:flex-col')}>
        {children}
      </main>
      {footer && <SiteFooter />}
    </div>
  )
}
