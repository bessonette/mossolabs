import { useCallback, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { CountdownDialog } from '@/components/popups/countdown-dialog'
import { CountdownEmailDialog } from '@/components/popups/countdown-email-dialog'
import { CountdownTable } from '@/components/popups/countdown-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { previewCountdownImage, useCountdowns, useDeleteLiveElement, useSaveCountdown, type Countdown, type CountdownLook } from '@/hooks/useLiveElements'
import { plural } from '@/lib/format'
import { gifBrandColours, usedByText } from '@/lib/live-elements'
import { resolveSettings } from '@/lib/mjml/settings'
import { useStyles } from '@/hooks/useStyles'

export const Route = createFileRoute('/a/$agency/w/$workspace/countdowns')({
  component: CountdownsPage,
})

function CountdownsPage() {
  const { agency, workspace } = Route.useParams()
  const countdowns = useCountdowns(agency, workspace)
  const save = useSaveCountdown(agency, workspace)
  const remove = useDeleteLiveElement(agency, workspace, 'countdowns')
  const canWrite = useCanWrite(agency)
  // `null`: a new one; a countdown: editing it; undefined: closed.
  const [editing, setEditing] = useState<Countdown | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Countdown | null>(null)
  const [emailing, setEmailing] = useState<Countdown | null>(null)
  const saveLook = useSaveCountdown(agency, workspace)
  const styles = useStyles(agency, workspace)
  const brand = useMemo(() => {
    const base = styles.data?.find((s) => s.is_base)
    return base ? gifBrandColours(resolveSettings(base.settings).colors) : undefined
  }, [styles.data])
  // The image for a look, with the countdown's timing as saved.
  const preview = useCallback(
    (look: CountdownLook) =>
      emailing
        ? previewCountdownImage(agency, workspace, { mode: emailing.mode, ends_at: emailing.ends_at, after: emailing.after, ended_text: emailing.ended_text, gif: look })
        : Promise.reject(new Error('No countdown')),
    [agency, workspace, emailing],
  )

  return (
    <>
      <SectionHeader
        title="Countdowns"
        description={countdowns.data ? plural(countdowns.data.length, 'countdown') : 'Countdowns this client’s pop-ups and emails show.'}
        actions={
          <Button variant="brand" onClick={() => setEditing(null)} disabled={!canWrite}>
            <Plus />
            New countdown
          </Button>
        }
      />
      {countdowns.isPending ? (
        <PageLoader />
      ) : countdowns.error ? (
        <ErrorAlert error={countdowns.error} />
      ) : countdowns.data.length === 0 ? (
        <EmptyState
          icon={Timer}
          title="No countdowns yet"
          description="A countdown to the end of a sale, or a few minutes for each visitor. Make one here, then add it to a pop-up or, for a deadline, an email."
        />
      ) : (
        <CountdownTable countdowns={countdowns.data} onEdit={setEditing} onEmail={setEmailing} onDelete={setDeleting} />
      )}

      <CountdownDialog
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(undefined)
            save.reset()
          }
        }}
        countdown={editing}
        error={save.error}
        isPending={save.isPending}
        onSubmit={(body) =>
          save.mutate(
            { id: editing?.id, body },
            {
              onSuccess: (c) => {
                toast.success(editing ? `Saved “${c.name}”` : `Created “${c.name}”`)
                setEditing(undefined)
              },
            },
          )
        }
      />
      <CountdownEmailDialog
        open={!!emailing}
        onOpenChange={(open) => {
          if (!open) {
            setEmailing(null)
            saveLook.reset()
          }
        }}
        countdown={emailing}
        preview={preview}
        brand={brand}
        error={saveLook.error}
        isPending={saveLook.isPending}
        onSave={(gif) =>
          emailing &&
          saveLook.mutate(
            { id: emailing.id, body: { gif } },
            {
              onSuccess: (c) => {
                toast.success(`Saved the email image of “${c.name}”`)
                setEmailing(null)
              },
            },
          )
        }
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null)
            remove.reset()
          }
        }}
        title="Delete this countdown?"
        description={
          deleting
            ? deleting.used_by.length
              ? `“${deleting.name}” is in ${usedByText(deleting.used_by)}. They will show nothing in its place until you choose another and publish again.`
              : `“${deleting.name}” will be deleted. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete countdown"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(`Deleted “${deleting.name}”`)
              setDeleting(null)
            },
          })
        }
      />
    </>
  )
}
