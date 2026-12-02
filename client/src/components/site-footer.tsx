import { Link } from '@tanstack/react-router'
import { PAGE_GUTTER } from '@/components/page-container'
import { APP_NAME } from '@/lib/app'
import { cn } from '@/lib/utils'

const linkClass = 'rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/** The footer under every page in the AppShell: name, copyright, a few links. */
export function SiteFooter({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <footer className={cn('border-t text-sm text-muted-foreground', className)} {...props}>
      <div className={cn(PAGE_GUTTER, 'flex min-h-16 flex-wrap items-center gap-x-6 gap-y-3 py-5')}>
        <span>
          © {new Date().getFullYear()} {APP_NAME}
        </span>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-5 sm:ml-auto">
          <Link to="/about" className={linkClass}>
            About
          </Link>
        </nav>
      </div>
    </footer>
  )
}
