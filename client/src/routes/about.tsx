import { createFileRoute } from '@tanstack/react-router'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { APP_NAME } from '@/lib/app'
import { BASE_URL } from '@/lib/api'

export const Route = createFileRoute('/about')({
  component: AboutPage,
})

const STACK = [
  ['API', 'Laravel, Sanctum bearer tokens, Scramble (OpenAPI)'],
  ['Client', 'Vite, React, TypeScript, TanStack Router + Query + Form, zod'],
  ['UI', 'Tailwind CSS 4, shadcn/ui, lucide-react, Storybook'],
] as const

function AboutPage() {
  return (
    <PageContainer width="narrow">
      <PageHeader title={`About ${APP_NAME}`} description="What this app is built with." />
      <Card>
        <CardHeader>
          <CardTitle>Stack</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="space-y-3 text-sm">
            {STACK.map(([k, v], i) => (
              <div key={k}>
                {i > 0 && <Separator className="mb-3" />}
                <dt className="font-medium">{k}</dt>
                <dd className="text-muted-foreground">{v}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      <p className="mt-6 text-sm text-muted-foreground">
        API: <code className="font-mono">{BASE_URL}</code>
      </p>
    </PageContainer>
  )
}
