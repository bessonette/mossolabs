import { AlertCircle, Inbox, Loader2 } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { isApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'

// The three states every React Query page renders: loading, error, empty.
//
//   const { data, isPending, error } = useProjects()
//   if (isPending) return <PageLoader />
//   if (error) return <ErrorAlert error={error} />
//   if (!data.length) return <EmptyState title="No projects yet" action={…} />

export interface SpinnerProps {
  className?: string
  /** Accessible label; omit when the surrounding text already says "Loading…". */
  label?: string
}
/** Inline spinner for buttons and small slots. Use PageLoader for whole regions. */
export function Spinner({ className, label }: SpinnerProps) {
  return (
    <Loader2
      className={cn('size-4 shrink-0 animate-spin', className)}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'status' : undefined}
    />
  )
}

export interface PageLoaderProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string
  /** `page` centres in the viewport; `inline` sits in flow (default). */
  variant?: 'inline' | 'page'
}
export function PageLoader({ label = 'Loading…', variant = 'inline', className, ...props }: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-center justify-center gap-2 text-muted-foreground',
        variant === 'page' ? 'min-h-[50vh]' : 'py-8',
        className,
      )}
      {...props}
    >
      <Spinner />
      <span>{label}</span>
    </div>
  )
}

export interface ErrorAlertProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode
  /** An ApiError (its message, plus its 422 field errors as a list), an Error, a string, or anything with `.message`. */
  error?: unknown
  /** Compact variant for inside forms: no title, no field list. */
  compact?: boolean
  action?: React.ReactNode
}
/**
 * shadcn's destructive Alert. Text children replace the error's message; other children
 * (e.g. a list of what failed) render under it. An ApiError with several field errors lists them
 * (Laravel's 422 message only names the first).
 */
export function ErrorAlert({ title, error, compact, action, className, children, ...props }: ErrorAlertProps) {
  const textChild = typeof children === 'string' || typeof children === 'number'
  const message = textChild ? String(children) : errorMessage(error)
  const fieldErrors =
    !compact && isApiError(error) ? [...new Set(Object.values(error.errors).flat())] : []
  const heading = title ?? (compact ? undefined : isApiError(error) && error.status === 422 ? 'Please check the form' : 'Something went wrong')
  return (
    <Alert variant="destructive" className={cn(compact && 'py-2', className)} {...props}>
      <AlertCircle aria-hidden />
      {heading && <AlertTitle>{heading}</AlertTitle>}
      <AlertDescription>
        {fieldErrors.length > 1 ? (
          <ul className="list-inside list-disc">
            {fieldErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : (
          message && <p>{message}</p>
        )}
        {!textChild && children}
        {action && <div className="mt-2">{action}</div>}
      </AlertDescription>
    </Alert>
  )
}

export interface EmptyStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode
  description?: React.ReactNode
  icon?: React.ComponentType<{ className?: string }>
  /** Primary CTA, e.g. a "Create your first project" button. */
  action?: React.ReactNode
  /** `card` stands alone on a page; `plain` sits inside an existing Card (no second border). */
  variant?: 'card' | 'plain'
}
export function EmptyState({ title, description, icon: Icon = Inbox, action, variant = 'card', className, ...props }: EmptyStateProps) {
  return (
    <div
      className={cn('text-center', variant === 'card' ? 'rounded-xl border border-dashed p-10' : 'px-4 py-6', className)}
      {...props}
    >
      <Icon className={cn('mx-auto mb-3 text-muted-foreground', variant === 'card' ? 'size-8' : 'size-6')} aria-hidden />
      <p className="font-medium">{title}</p>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}
