import { useCallback, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { CountdownDialog } from '@/components/popups/countdown-dialog'
import { CountdownEmailDialog } from '@/components/popups/countdown-email-dialog'
import { CountdownTable } from '@/components/popups/countdown-table'
import { SavedLooks } from '@/components/popups/saved-looks'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import { previewCountdownImage, useCountdowns, useDeleteLiveElement, useSaveCountdown, type Countdown, type CountdownLook } from '@/hooks/useLiveElements'
import { plural } from '@/lib/format'
import { gifBrandColours, usedByText } from '@/lib/live-elements'
import { resolveSettings } from '@/lib/mjml/settings'
import { useStyles } from '@/hooks/useStyles'
import { useFonts } from '@/hooks/useFonts'
import { useDeleteLook, useLooks, useSaveLook, type Look } from '@/hooks/useLooks'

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
  const saveImage = useSaveCountdown(agency, workspace)
  const looks = useLooks(agency, workspace)
  const saveLook = useSaveLook(agency, workspace)
  const deleteLook = useDeleteLook(agency, workspace)
  const [deletingLook, setDeletingLook] = useState<Look | null>(null)
  const styles = useStyles(agency, workspace)
  const fonts = useFonts(agency, workspace)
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

      {!!looks.data?.length && (
        <section className="mt-10">
          <SectionHeader
            title="Saved looks"
            description="Styles to copy onto a pop-up’s countdown (its Preset) or a countdown’s email image (Start from a look). Changing a look later changes nothing already styled."
          />
          <SavedLooks looks={looks.data} onDelete={canWrite ? (l) => setDeletingLook(looks.data.find((x) => x.id === l.id) ?? null) : undefined} />
        </section>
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
            saveImage.reset()
          }
        }}
        countdown={emailing}
        preview={preview}
        brand={brand}
        fonts={fonts.data}
        looks={looks.data}
        onSaveLook={
          canWrite
            ? (name, settings) =>
                saveLook.mutateAsync({ body: { kind: 'countdown', name, settings } }).then((l) => toast.success(`Saved the look “${l.name}”`))
            : undefined
        }
        error={saveImage.error}
        isPending={saveImage.isPending}
        onSave={(gif) =>
          emailing &&
          saveImage.mutate(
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
      <ConfirmDialog
        open={!!deletingLook}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingLook(null)
            deleteLook.reset()
          }
        }}
        title="Delete this look?"
        description={deletingLook ? `“${deletingLook.name}” will no longer be offered. Countdowns styled with it keep their look.` : undefined}
        confirmLabel="Delete look"
        variant="destructive"
        isPending={deleteLook.isPending}
        error={deleteLook.error}
        onConfirm={() =>
          deletingLook &&
          deleteLook.mutate(deletingLook.id, {
            onSuccess: () => {
              toast.success(`Deleted the look “${deletingLook.name}”`)
              setDeletingLook(null)
            },
          })
        }
      />
    </>
  )
}
