import { createFileRoute, Link } from '@tanstack/react-router'
import { MailCheck } from 'lucide-react'
import { z } from 'zod'
import { AuthCard } from '@/components/auth-card'
import { ForgotPasswordForm } from '@/components/forgot-password-form'
import { Button } from '@/components/ui/button'
import { useForgotPassword } from '@/hooks/useAuth'
import { requireGuest } from '@/lib/route-guards'

export const Route = createFileRoute('/forgot-password')({
  beforeLoad: requireGuest,
  validateSearch: z.object({ email: z.string().optional().catch(undefined) }),
  component: ForgotPassword,
})

/** Neutral by design: the API never says whether an account uses the email. */
const SENT_MESSAGE = "If an account exists for that email, we've sent a link to reset the password."

function ForgotPassword() {
  const { email } = Route.useSearch()
  const forgot = useForgotPassword()

  if (forgot.isSuccess) {
    return (
      <AuthCard
        icon={MailCheck}
        title="Check your email"
        description={`${forgot.data?.message ?? SENT_MESSAGE} The link expires in 60 minutes.`}
      >
        <Button asChild className="w-full">
          <Link to="/login">Back to log in</Link>
        </Button>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Reset your password"
      description="Enter the email you log in with and we'll send you a link to choose a new password."
      footer={
        <span>
          Remembered it?{' '}
          <Link to="/login" className="text-foreground underline underline-offset-4">
            Log in
          </Link>
        </span>
      }
    >
      <ForgotPasswordForm
        defaultEmail={email}
        onSubmit={(body) => forgot.mutate(body)}
        error={forgot.error}
        isPending={forgot.isPending}
      />
    </AuthCard>
  )
}
