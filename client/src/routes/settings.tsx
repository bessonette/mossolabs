import { createFileRoute } from '@tanstack/react-router'
import { toast } from 'sonner'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { PasswordForm } from '@/components/settings/password-form'
import { ProfileForm } from '@/components/settings/profile-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useUpdatePassword, useUpdateProfile, useUser } from '@/hooks/useAuth'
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
      <PageHeader title="Settings" description="Your profile and password." />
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
        </div>
      )}
    </PageContainer>
  )
}
