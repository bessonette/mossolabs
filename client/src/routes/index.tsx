import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { HOME_PATH } from '@/hooks/useAuth'
import { getAuthToken } from '@/lib/api'
import { APP_NAME } from '@/lib/app'

export const Route = createFileRoute('/')({
  // Signed in: the app's home is the projects list. Guests get the landing below.
  beforeLoad: () => {
    if (getAuthToken()) throw redirect({ to: HOME_PATH })
  },
  component: Landing,
})

const POINTS = [
  { title: 'Projects', body: 'Create projects, track their status and see every change in the activity log.' },
  { title: 'Invite-only', body: 'Accounts come from invite links that staff create and send.' },
  { title: 'One contract', body: 'A Laravel API and a React app, typed end to end from the API’s OpenAPI document.' },
]

function Landing() {
  return (
    <PageContainer>
      <PageHeader
        title={`Welcome to ${APP_NAME}`}
        description="Log in to see your projects. New here? Ask for an invite."
        actions={
          <>
            <Button asChild variant="ghost">
              <Link to="/about">About</Link>
            </Button>
            <Button asChild>
              <Link to="/login">Log in</Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4 md:grid-cols-3">
        {POINTS.map((p) => (
          <Card key={p.title}>
            <CardHeader>
              <CardTitle>{p.title}</CardTitle>
              <CardDescription>{p.body}</CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        ))}
      </div>
    </PageContainer>
  )
}
