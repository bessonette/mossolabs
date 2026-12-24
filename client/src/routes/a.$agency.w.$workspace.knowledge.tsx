import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { BookOpen, Plus, Search, SearchX } from 'lucide-react'
import { z } from 'zod'
import { DocList } from '@/components/knowledge/doc-list'
import { NameDialog } from '@/components/name-dialog'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCanWrite } from '@/hooks/useAgencies'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useCreateDoc, useDocs } from '@/hooks/useDocs'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/w/$workspace/knowledge')({
  validateSearch: z.object({ q: z.string().optional().catch(undefined) }),
  component: KnowledgePage,
})

function KnowledgePage() {
  const { agency, workspace } = Route.useParams()
  const { q = '' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const debouncedQ = useDebouncedValue(q.trim(), 250)
  const docs = useDocs(agency, workspace, debouncedQ || undefined)
  const create = useCreateDoc(agency, workspace)
  const [creating, setCreating] = useState(false)
  const canWrite = useCanWrite(agency) // read-only agency: the banner above says why

  return (
    <>
      <SectionHeader
        title="Knowledge"
        description={
          docs.data
            ? `${plural(docs.data.length, 'doc')}${debouncedQ ? ' match' : ''}`
            : 'What everyone who works on this client should know.'
        }
        actions={
          <Button variant="brand" onClick={() => setCreating(true)} disabled={!canWrite}>
            <Plus />
            New doc
          </Button>
        }
      />
      <div role="search" className="relative mb-4 w-full sm:w-72">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => navigate({ search: { q: e.target.value || undefined }, replace: true })}
          placeholder="Search docs…"
          aria-label="Search docs"
          className="pl-8"
        />
      </div>
      {docs.isPending ? (
        <PageLoader />
      ) : docs.error ? (
        <ErrorAlert error={docs.error} />
      ) : docs.data.length === 0 ? (
        debouncedQ ? (
          <EmptyState icon={SearchX} title="No docs match" description="Search looks in titles and the text. Try another word." />
        ) : (
          <EmptyState
            icon={BookOpen}
            title="No docs yet"
            description="Keep what everyone who works on this client should know: the brand voice, sending details, contacts, how-tos. Agents read them too."
          />
        )
      ) : (
        <DocList agency={agency} workspace={workspace} docs={docs.data} stale={docs.isPlaceholderData || q.trim() !== debouncedQ} />
      )}

      <NameDialog
        open={creating}
        onOpenChange={(open) => {
          setCreating(open)
          if (!open) create.reset()
        }}
        title="New doc"
        description="Give it a title; you write the rest next, in Markdown."
        label="Title"
        submitLabel="Create doc"
        error={create.error}
        isPending={create.isPending}
        onSubmit={({ name }) =>
          create.mutate(
            { title: name },
            {
              onSuccess: (d) =>
                void navigate({ to: '/a/$agency/w/$workspace/knowledge/$doc', params: { agency, workspace, doc: String(d.id) } }),
            },
          )
        }
      />
    </>
  )
}
