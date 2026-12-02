import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { Clock } from 'lucide-react'
import { z } from 'zod'
import { AuthCard } from '@/components/auth-card'
import { ResetPasswordForm } from '@/components/reset-password-form'
import { Button } from '@/components/ui/button'
import { isResetLinkRejected, useResetPassword } from '@/hooks/useAuth'
import { requireGuest } from '@/lib/route-guards'

/** The link in the reset email: FRONTEND_URL/reset-password?token=…&email=… (ResetPasswordNotification). */
const searchSchema = z.object({
  token: z.string().optional().catch(undefined),
  email: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/reset-password')({
  beforeLoad: requireGuest,
  validateSearch: searchSchema,
  component: ResetPassword,
})

function ResetPassword() {
  const { token, email } = Route.useSearch()
  const reset = useResetPassword()
  const navigate = useNavigate()

  if (!token || !email || isResetLinkRejected(reset.error)) {
    return (
      <AuthCard
        icon={Clock}
        title="This reset link is invalid or has expired"
        description="Each link works once and expires after 60 minutes. Ask for a new one."
      >
        <Button asChild className="w-full">
          <Link to="/forgot-password" search={{ email }}>
            Ask for a new link
          </Link>
        </Button>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Choose a new password"
      description={
        <>
          For <span className="font-medium text-foreground">{email}</span>. This logs the account out everywhere.
        </>
      }
    >
      <ResetPasswordForm
        error={reset.error}
        isPending={reset.isPending}
        onSubmit={(values) =>
          reset.mutate(
            { token, email, ...values },
            { onSuccess: () => navigate({ to: '/login', search: { reset: 'done', email } }) },
          )
        }
      />
    </AuthCard>
  )
}
