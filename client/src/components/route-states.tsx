import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { PageContainer } from '@/components/page-container'
import { errorMessage } from '@/lib/errors'

/** Shared frame for the 404 and error pages: a title, one line, the actions. */
function RouteState({ title, children, action }: { title: string; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <PageContainer width="narrow" centered>
      <div className="flex flex-col items-start gap-4 py-16">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        <div className="text-muted-foreground">{children}</div>
        <div className="mt-2">{action}</div>
      </div>
    </PageContainer>
  )
}

/** Root route `notFoundComponent` (and the router default): any unmatched URL. */
export function NotFound() {
  return (
    <RouteState
      title="Page not found"
      action={
        <Button asChild>
          <Link to="/">Back to home</Link>
        </Button>
      }
    >
      Nothing is at this address. Check the link, or start again from the home page.
    </RouteState>
  )
}

/** Router `defaultErrorComponent`: a render or loader error in any route. */
export function RouteError({ error, reset }: Pick<ErrorComponentProps, 'error' | 'reset'>) {
  const router = useRouter()
  const message = errorMessage(error)
  return (
    <RouteState
      title="Something went wrong"
      action={
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              reset?.()
              router.invalidate()
            }}
          >
            Try again
          </Button>
          <Button asChild variant="ghost">
            <Link to="/">Back to home</Link>
          </Button>
        </div>
      }
    >
      <p>This page could not be shown. Try again, or return to the home page.</p>
      {message && (
        <p role="alert" className="mt-3 rounded-md border bg-muted px-3 py-2 font-mono text-sm text-foreground">
          {message}
        </p>
      )}
    </RouteState>
  )
}
