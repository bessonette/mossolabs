import { Link, type LinkProps } from '@tanstack/react-router'
import { cn } from '@/lib/utils'

const ITEMS: { to: LinkProps['to']; label: string; exact?: boolean }[] = [
  { to: '/staff', label: 'Overview', exact: true },
  { to: '/staff/agencies', label: 'Agencies' },
  { to: '/staff/users', label: 'Users' },
  { to: '/staff/invites', label: 'Invites' },
  { to: '/staff/usage', label: 'Overage' },
]

/** Tabs-style links between the staff pages (under each staff page's header). */
export function StaffNav({ className }: { className?: string }) {
  return (
    <nav aria-label="Staff" className={cn('mb-6 flex gap-1 overflow-x-auto border-b', className)}>
      {ITEMS.map((item) => (
        <Link
          key={String(item.to)}
          to={item.to}
          activeOptions={{ exact: item.exact }}
          className={cn(
            '-mb-px border-b-2 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground',
            'focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
            'data-[status=active]:border-foreground data-[status=active]:font-medium data-[status=active]:text-foreground',
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
