import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AuthCard } from '@/components/auth-card'
import { LoginForm } from '@/components/login-form'
import { useLogin } from '@/hooks/useAuth'
import { APP_NAME } from '@/lib/app'
import { requireGuest } from '@/lib/route-guards'

const searchSchema = z.object({
  /** Where to go after login (set by requireAuth / a 401; read by consumeNextParam). */
  next: z.string().optional().catch(undefined),
  /** `done` after /reset-password succeeded: show the "password changed" notice. */
  reset: z.literal('done').optional().catch(undefined),
  /** Prefill the email field (after a reset). */
  email: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/login')({
  beforeLoad: requireGuest,
  validateSearch: searchSchema,
  component: Login,
})

function Login() {
  const login = useLogin()
  const { reset, email } = Route.useSearch()

  return (
    <AuthCard
      title="Log in"
      description={`Welcome back to ${APP_NAME}.`}
      footer={<span>No account? Accounts are by invitation. Ask your admin for an invite link.</span>}
    >
      <LoginForm
        onSubmit={(body) => login.mutate(body)}
        error={login.error}
        isPending={login.isPending}
        defaultEmail={email}
        notice={reset === 'done' ? 'Your password has been changed. Log in with the new one.' : undefined}
      />
    </AuthCard>
  )
}
