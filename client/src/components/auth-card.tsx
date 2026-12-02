import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { PageHeader } from '@/components/page-header'
import { cn } from '@/lib/utils'

/**
 * Vertically-centred region between the top bar (56px) and the footer (~64px) for single-task
 * pages (login, sign-up, forgot/reset password, invite links).
 */
export function AuthShell({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex min-h-[calc(100svh-7.5rem)] items-center justify-center px-4 py-12 sm:px-8', className)}
      {...props}
    >
      {children}
    </div>
  )
}

export interface AuthCardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode
  description?: React.ReactNode
  /** Shown above the title, e.g. a success or warning icon. */
  icon?: React.ComponentType<{ className?: string }>
  /** Separated strip under the body, e.g. "No account? Ask for an invite." */
  footer?: React.ReactNode
  width?: 'sm' | 'md'
}

/**
 * A centred Card whose title is the page's h1 (PageHeader size="sm" align="center"). Use it for
 * every auth / invite page so they all look alike:
 *
 *   <AuthCard title="Log in" footer={<Link to="/forgot-password">Forgot your password?</Link>}>
 *     <LoginForm />
 *   </AuthCard>
 */
export function AuthCard({ title, description, icon: Icon, footer, width = 'sm', className, children, ...props }: AuthCardProps) {
  return (
    <AuthShell>
      <Card className={cn('w-full gap-0 py-0', width === 'md' ? 'max-w-lg' : 'max-w-sm', className)} {...props}>
        <CardContent className="px-6 pt-8 pb-6">
          {Icon && (
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Icon className="size-6" />
            </div>
          )}
          <PageHeader size="sm" align="center" title={title} description={description} className={cn(!children && 'mb-0')} />
          {children}
        </CardContent>
        {footer && (
          <CardFooter className="justify-center border-t bg-muted/40 px-6 py-4 text-center text-sm text-muted-foreground [.border-t]:pt-4">
            {footer}
          </CardFooter>
        )}
      </Card>
    </AuthShell>
  )
}
