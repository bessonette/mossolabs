import { createFileRoute, Link } from '@tanstack/react-router'
import { Clock, XCircle } from 'lucide-react'
import { AuthCard, AuthShell } from '@/components/auth-card'
import { InviteSignUpForm } from '@/components/invite-sign-up-form'
import { PageLoader } from '@/components/query-state'
import { RoleBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { useIsLoggedIn, useLogout, useRegister, useUser } from '@/hooks/useAuth'
import { useInvitePreview } from '@/hooks/useInvites'
import { isApiError } from '@/lib/api'
import { APP_NAME } from '@/lib/app'
import { fmtDate } from '@/lib/format'

export const Route = createFileRoute('/invites/$token')({
  component: InvitePage,
})

/** The link staff send (InviteResource.url): preview the invite, then sign up with it. */
function InvitePage() {
  const { token } = Route.useParams()
  const loggedIn = useIsLoggedIn()
  const preview = useInvitePreview(token)
  const register = useRegister()
  const tokenRejected = isApiError(register.error) && !!register.error.fieldError('invite_token')

  if (preview.isPending) {
    return (
      <AuthShell>
        <PageLoader label="Loading invite…" />
      </AuthShell>
    )
  }

  if (preview.isError) {
    const notFound = isApiError(preview.error) && preview.error.status === 404
    return (
      <AuthCard
        icon={XCircle}
        title={notFound ? 'This invite was not found' : 'This invite could not be loaded'}
        description={notFound ? 'Check that you copied the whole link.' : 'Try again in a moment.'}
      >
        <Button asChild className="w-full">
          <Link to="/">Go to the home page</Link>
        </Button>
      </AuthCard>
    )
  }

  const invite = preview.data
  if (!invite.valid || tokenRejected) {
    return (
      <AuthCard
        icon={Clock}
        title="This invite is no longer valid"
        description="It has expired, been revoked or been used up. Ask the person who sent it for a new one."
      />
    )
  }

  if (loggedIn) return <AlreadySignedIn />

  return (
    <AuthCard
      width="md"
      title="Create your account"
      description={`You've been invited to ${APP_NAME}.`}
      footer={
        <span>
          Already have an account?{' '}
          <Link to="/login" className="text-foreground underline underline-offset-4">
            Log in
          </Link>
        </span>
      }
    >
      <div className="mb-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          Role <RoleBadge value={invite.role} />
        </span>
        <span aria-hidden>·</span>
        <span>Expires {fmtDate(invite.expires_at)}</span>
      </div>
      <InviteSignUpForm
        lockedEmail={invite.email}
        onSubmit={(values) => register.mutate({ ...values, invite_token: token })}
        error={register.error}
        isPending={register.isPending}
      />
    </AuthCard>
  )
}

/** Invites create new accounts; a signed-in user has to log out first. */
function AlreadySignedIn() {
  const { data: user } = useUser()
  const logout = useLogout()
  return (
    <AuthCard
      title="You're already signed in"
      description={`This invite creates a new account. Log out${user ? ` of ${user.email}` : ''} first, then open the link again.`}
    >
      <div className="flex flex-col gap-2">
        <Button onClick={() => logout.mutate()} disabled={logout.isPending}>
          Log out
        </Button>
        <Button asChild variant="ghost">
          <Link to="/projects">Go to your projects</Link>
        </Button>
      </div>
    </AuthCard>
  )
}
