import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Download, Inbox, Search, SearchX, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ForgetPersonDialog } from '@/components/popups/forget-person-dialog'
import { SubmissionsTable } from '@/components/popups/submissions-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { useAgency } from '@/hooks/useAgencies'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { usePopups } from '@/hooks/usePopups'
import {
  SUBMISSIONS_PER_PAGE,
  useDeleteSubmission,
  useDeleteSubmissionsByEmail,
  useExportSubmissions,
  useSubmissions,
  useSubmissionsOverview,
  type FormSubmission,
} from '@/hooks/useSubmissions'
import { useWorkspace } from '@/hooks/useWorkspaces'
import { canManage, isOwner } from '@/lib/constants'
import { fmtNum, plural } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/w/$workspace/signups')({
  validateSearch: z.object({
    /** One pop-up's sign-ups. */
    popup: z.coerce.number().int().positive().optional().catch(undefined),
    q: z.string().optional().catch(undefined),
    page: z.coerce.number().int().min(1).optional().catch(undefined),
  }),
  component: SignupsPage,
})

function SignupsPage() {
  const { agency, workspace } = Route.useParams()
  const { popup, q = '', page = 1 } = Route.useSearch()
  const navigate = Route.useNavigate()
  const debouncedQ = useDebouncedValue(q, 250)
  const filters = { popup, q: debouncedQ }

  const me = useAgency(agency).data
  const client = useWorkspace(agency, workspace).data
  const manager = canManage(me?.role)
  const popups = usePopups(agency, workspace)
  const list = useSubmissions(agency, workspace, filters, page)
  const overview = useSubmissionsOverview(agency, workspace, filters)
  const exportCsv = useExportSubmissions(agency, workspace)
  const remove = useDeleteSubmission(agency, workspace)
  const forget = useDeleteSubmissionsByEmail(agency, workspace)
  const [deleting, setDeleting] = useState<FormSubmission | null>(null)
  const [forgetting, setForgetting] = useState(false)

  const setSearch = (next: { popup?: number; q?: string; page?: number }) => navigate({ search: (s) => ({ ...s, page: undefined, ...next }), replace: true })
  const filtered = popup !== undefined || q !== ''
  const o = overview.data
  const total = list.data?.meta.total ?? 0
  const lastPage = list.data?.meta.last_page ?? 1

  return (
    <>
      <SectionHeader
        title="Sign-ups"
        description={o ? `${plural(o.visible, 'sign-up')}${filtered ? ' match' : ''}` : 'People who signed up through this client’s pop-up forms.'}
        actions={
          manager && (
            <>
              <Button variant="outline" onClick={() => setForgetting(true)}>
                <UserX />
                Delete a person
              </Button>
              <Button
                variant="brand"
                disabled={!o?.visible || exportCsv.isPending}
                onClick={() => exportCsv.mutate(filters, { onError: (e) => toast.error(e instanceof Error ? e.message : 'The export failed.') })}
              >
                <Download />
                Export CSV
              </Button>
            </>
          )
        }
      />

      {o && o.held > 0 && (
        <Alert className="mb-4">
          <AlertTitle>
            {plural(o.held, 'sign-up')} {o.held === 1 ? 'is' : 'are'} held back
          </AlertTitle>
          <AlertDescription>
            <p>
              {o.plan_name ?? 'Your plan'} includes {fmtNum(o.month.limit)} sign-ups a month across all clients. Every sign-up is kept; those over the limit show
              here, and in exports, once the plan covers them.{' '}
              {isOwner(me?.role) ? (
                <Link to="/a/$agency/billing" params={{ agency }} className="underline underline-offset-4">
                  Change the plan
                </Link>
              ) : (
                'Ask an owner to change the plan.'
              )}
            </p>
          </AlertDescription>
        </Alert>
      )}

      <div role="search" className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={q} onChange={(e) => setSearch({ q: e.target.value || undefined })} placeholder="Search email…" aria-label="Search sign-ups by email" className="pl-8" />
        </div>
        <NativeSelect
          aria-label="Pop-up"
          className="w-full sm:w-60"
          value={popup ?? ''}
          onChange={(e) => setSearch({ popup: e.target.value ? Number(e.target.value) : undefined })}
          placeholder="All pop-ups"
          options={(popups.data ?? []).map((p) => ({ value: String(p.id), label: p.name }))}
        />
        {o && o.month.limit !== null && (
          <span className="text-sm text-muted-foreground sm:ml-auto">
            {fmtNum(o.month.used)} of {fmtNum(o.month.limit)} this month, all clients
          </span>
        )}
      </div>

      {list.isPending ? (
        <PageLoader />
      ) : list.error ? (
        <ErrorAlert error={list.error} />
      ) : list.data.data.length === 0 ? (
        <EmptyState
          icon={filtered ? SearchX : Inbox}
          title={filtered ? 'No sign-ups match' : 'No sign-ups yet'}
          description={
            filtered ? 'Try another address or pop-up.' : 'Add a Form to a pop-up and publish it: sign-ups from the client’s website arrive here, kept for 12 months.'
          }
        />
      ) : (
        <>
          <SubmissionsTable submissions={list.data.data} onDelete={manager ? setDeleting : undefined} hidePopup={popup !== undefined} className={list.isPlaceholderData ? 'opacity-60' : undefined} />
          {lastPage > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                {fmtNum((page - 1) * SUBMISSIONS_PER_PAGE + 1)}–{fmtNum(Math.min(page * SUBMISSIONS_PER_PAGE, total))} of {fmtNum(total)}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setSearch({ page: page - 1 > 1 ? page - 1 : undefined, popup, q: q || undefined })}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => setSearch({ page: page + 1, popup, q: q || undefined })}>
                  Next
                </Button>
              </div>
            </nav>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null)
            remove.reset()
          }
        }}
        title="Delete this sign-up?"
        description={deleting ? `The sign-up from ${deleting.email} will be deleted. This can't be undone.` : undefined}
        confirmLabel="Delete sign-up"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(`Deleted the sign-up from ${deleting.email}`)
              setDeleting(null)
            },
          })
        }
      />
      <ForgetPersonDialog
        open={forgetting}
        onOpenChange={(open) => {
          setForgetting(open)
          if (!open) forget.reset()
        }}
        client={client?.name ?? 'this client'}
        isPending={forget.isPending}
        error={forget.error}
        onSubmit={(email) =>
          forget.mutate(email, {
            onSuccess: ({ deleted }) => {
              toast.success(deleted ? `Deleted ${plural(deleted, 'sign-up')} from ${email}` : `No sign-ups from ${email}`)
              setForgetting(false)
            },
          })
        }
      />
    </>
  )
}
