import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { NameForm } from '@/components/name-form'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { agencyQueryOptions, useUpdateAgency } from '@/hooks/useAgencies'
import { requireManager } from '@/lib/route-guards'

export const Route = createFileRoute('/a/$agency/settings')({
  loader: ({ context, params }) => requireManager(context.queryClient, params.agency),
  component: AgencySettingsPage,
})

function AgencySettingsPage() {
  const { agency: slug } = Route.useParams()
  const { data: agency } = useSuspenseQuery(agencyQueryOptions(slug))
  const update = useUpdateAgency(slug)
  return (
    <PageContainer width="narrow">
      <PageHeader title="Settings" description="Agency details. Owners and admins can change them." />
      <Card>
        <CardHeader>
          <CardTitle>Agency name</CardTitle>
          <CardDescription>
            Renaming keeps the address: <span className="font-mono text-foreground">/a/{agency.slug}</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <NameForm
            key={agency.name}
            label="Name"
            defaultValue={agency.name}
            submitLabel="Save name"
            submitVariant="brand"
            error={update.error}
            isPending={update.isPending}
            onSubmit={(body) => update.mutate(body, { onSuccess: (a) => toast.success(`Renamed to “${a.name}”`) })}
          />
        </CardContent>
      </Card>
    </PageContainer>
  )
}
