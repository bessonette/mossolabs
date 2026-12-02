import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { ApiTokensSection } from '@/components/settings/api-tokens-section'
import { PasswordForm } from '@/components/settings/password-form'
import { ProfileForm } from '@/components/settings/profile-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAgencies } from '@/hooks/useAgencies'
import { type ApiToken, useApiTokens, useCreateApiToken, useRevokeApiToken } from '@/hooks/useApiTokens'
import { useUpdatePassword, useUpdateProfile, useUser } from '@/hooks/useAuth'
import { MCP_URL } from '@/lib/api'
import { requireAuth } from '@/lib/route-guards'

export const Route = createFileRoute('/settings')({
  beforeLoad: requireAuth,
  component: Settings,
})

function Settings() {
  const { data: user, isPending, error } = useUser()
  const profile = useUpdateProfile()
  const password = useUpdatePassword()

  return (
    <PageContainer width="narrow">
      <PageHeader title="Settings" description="Your profile, password and API tokens." />
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : (
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
              <CardDescription>Your name and the email you log in with.</CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileForm
                // Re-mount (fresh defaults) when the saved values change.
                key={`${user.name}|${user.email}`}
                defaultValues={{ name: user.name, email: user.email }}
                error={profile.error}
                isPending={profile.isPending}
                onSubmit={(body) => profile.mutate(body, { onSuccess: () => toast.success('Profile saved') })}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Password</CardTitle>
              <CardDescription>Enter your current password, then the new one twice.</CardDescription>
            </CardHeader>
            <CardContent>
              <PasswordForm
                error={password.error}
                isPending={password.isPending}
                onSubmit={(body) => password.mutateAsync(body).then(() => toast.success('Password changed'))}
              />
            </CardContent>
          </Card>
          <ApiTokens />
        </div>
      )}
    </PageContainer>
  )
}

/** The API tokens card. The new secret lives only in this component's state, until "Done". */
function ApiTokens() {
  const agencies = useAgencies()
  const tokens = useApiTokens()
  const create = useCreateApiToken()
  const revoke = useRevokeApiToken()
  const [created, setCreated] = useState<ApiToken | null>(null)
  const [revoking, setRevoking] = useState<ApiToken | null>(null)

  return (
    <>
      <ApiTokensSection
        mcpUrl={MCP_URL}
        agencies={agencies.data}
        tokens={tokens.data}
        loadError={agencies.error ?? tokens.error}
        created={created}
        onCreate={(body) =>
          create.mutate(body, {
            onSuccess: (token) => {
              setCreated(token)
              // Drop the mutation's copy of the secret: the state above is the only one.
              create.reset()
              toast.success('Token created')
            },
          })
        }
        createError={create.error}
        isCreating={create.isPending}
        onDone={() => setCreated(null)}
        onRevoke={(token) => {
          revoke.reset()
          setRevoking(token)
        }}
      />
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(open) => !open && setRevoking(null)}
        title="Revoke this token?"
        description={
          revoking && (
            <>
              <strong>{revoking.name}</strong> stops working at once. Any agent using it loses access to{' '}
              {revoking.agency?.name ?? 'its agency'}.
            </>
          )
        }
        confirmLabel="Revoke token"
        variant="destructive"
        isPending={revoke.isPending}
        error={revoke.error}
        onConfirm={() =>
          revoking &&
          revoke.mutate(revoking.id, {
            onSuccess: () => {
              setRevoking(null)
              toast.success('Token revoked')
            },
          })
        }
      />
    </>
  )
}
