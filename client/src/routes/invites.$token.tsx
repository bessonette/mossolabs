import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { Clock, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { AcceptInviteForm } from '@/components/accept-invite-form'
import { AuthCard, AuthShell } from '@/components/auth-card'
import { InviteSignUpForm } from '@/components/invite-sign-up-form'
import { PageLoader } from '@/components/query-state'
import { RoleBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { useIsLoggedIn, useLogout, useRegister, useUser } from '@/hooks/useAuth'
import { useAcceptInvite, useInvitePreview, type InvitePreview } from '@/hooks/useInvites'
import { isApiError } from '@/lib/api'
import { APP_NAME } from '@/lib/app'
import { fmtDate } from '@/lib/format'

export const Route = createFileRoute('/invites/$token')({
  component: InvitePage,
})

/**
 * An invite link (InviteResource.url). An agency invite joins that agency with its role; a staff
 * invite (`agency: null`) founds a new agency, which the person names. Guests sign up here;
 * signed-in users accept. Either way they land in the agency.
 */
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

  const newAgency = invite.agency === null
  const title = invite.agency ? `Join ${invite.agency.name}` : 'Create your agency'
  const summary = (
    <div className="mb-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {invite.role && (
        <>
          <span className="inline-flex items-center gap-1.5">
            Role <RoleBadge value={invite.role} />
          </span>
          <span aria-hidden>·</span>
        </>
      )}
      <span>Expires {fmtDate(invite.expires_at)}</span>
    </div>
  )

  if (loggedIn) return <AcceptInvite token={token} invite={invite} title={title} summary={summary} />

  return (
    <AuthCard
      width="md"
      title={title}
      description={
        newAgency
          ? `You've been invited to set up an agency on ${APP_NAME}. Name it and create your account.`
          : `You've been invited to ${invite.agency?.name} on ${APP_NAME}. Create your account to join.`
      }
      footer={
        <span>
          Already have an account?{' '}
          <Link to="/login" search={{ next: `/invites/${token}` }} className="text-foreground underline underline-offset-4">
            Log in
          </Link>{' '}
          to accept it.
        </span>
      }
    >
      {summary}
      <InviteSignUpForm
        askAgencyName={newAgency}
        lockedEmail={invite.email}
        onSubmit={(values) => register.mutate({ ...values, invite_token: token })}
        error={register.error}
        isPending={register.isPending}
      />
    </AuthCard>
  )
}

/** A signed-in user: accept the invite as this account (or log out to use another). */
function AcceptInvite({
  token,
  invite,
  title,
  summary,
}: {
  token: string
  invite: InvitePreview
  title: string
  summary: React.ReactNode
}) {
  const { data: user } = useUser()
  const logout = useLogout()
  const accept = useAcceptInvite(token)
  const navigate = useNavigate()
  const newAgency = invite.agency === null

  return (
    <AuthCard
      width="md"
      title={title}
      description={user ? `Signed in as ${user.email}.` : undefined}
      footer={
        <span>
          Not you?{' '}
          <button
            type="button"
            className="text-foreground underline underline-offset-4"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            Log out
          </button>{' '}
          and open the link again.
        </span>
      }
    >
      {summary}
      <AcceptInviteForm
        askAgencyName={newAgency}
        submitLabel={newAgency ? 'Create agency' : `Join ${invite.agency?.name}`}
        error={accept.error}
        isPending={accept.isPending}
        onSubmit={(body) =>
          accept.mutate(body, {
            onSuccess: (agency) => {
              toast.success(newAgency ? `Created ${agency.name}` : `You joined ${agency.name}`)
              void navigate({ to: '/a/$agency', params: { agency: agency.slug }, replace: true })
            },
          })
        }
      />
    </AuthCard>
  )
}
