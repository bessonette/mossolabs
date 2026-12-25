import { useCallback, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus, Target } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { GoalLinksDialog } from '@/components/goals/goal-links-dialog'
import { GoalDialog } from '@/components/popups/goal-dialog'
import { GoalEmailDialog } from '@/components/popups/goal-email-dialog'
import { GoalTable } from '@/components/popups/goal-table'
import { SavedLooks } from '@/components/popups/saved-looks'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useAgency, useCanWrite } from '@/hooks/useAgencies'
import { useCreateGoalLink, useDeleteGoalLink, useGoalLinks, useGoalUpdates, useRestoreGoalUpdate, type GoalLink } from '@/hooks/useGoalLinks'
import { previewGoalImage, useDeleteLiveElement, useGoals, useSaveGoal, type Goal, type GoalImageLook } from '@/hooks/useLiveElements'
import { useStyles } from '@/hooks/useStyles'
import { useFonts } from '@/hooks/useFonts'
import { useDeleteLook, useLooks, useSaveLook, type Look } from '@/hooks/useLooks'
import { canManage } from '@/lib/constants'
import { goalAmount } from '@/lib/embed/live'
import { plural } from '@/lib/format'
import { restoreText } from '@/lib/goal-changes'
import { gifBrandColours, usedByText } from '@/lib/live-elements'
import { resolveSettings } from '@/lib/mjml/settings'

export const Route = createFileRoute('/a/$agency/w/$workspace/goals')({
  component: GoalsPage,
})

function GoalsPage() {
  const { agency, workspace } = Route.useParams()
  const goals = useGoals(agency, workspace)
  const save = useSaveGoal(agency, workspace)
  const remove = useDeleteLiveElement(agency, workspace, 'goals')
  const canWrite = useCanWrite(agency)
  // `null`: a new one; a goal: editing it; undefined: closed.
  const [editing, setEditing] = useState<Goal | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Goal | null>(null)
  const [emailing, setEmailing] = useState<Goal | null>(null)
  const [linking, setLinking] = useState<Goal | null>(null)
  const saveImage = useSaveGoal(agency, workspace)
  const styles = useStyles(agency, workspace)
  const fonts = useFonts(agency, workspace)
  const looks = useLooks(agency, workspace, 'goal')
  const saveLook = useSaveLook(agency, workspace)
  const deleteLook = useDeleteLook(agency, workspace)
  const [deletingLook, setDeletingLook] = useState<Look<'goal'> | null>(null)
  const brand = useMemo(() => {
    const base = styles.data?.find((s) => s.is_base)
    return base ? gifBrandColours(resolveSettings(base.settings).colors) : undefined
  }, [styles.data])
  // The image for a look, with the goal's numbers as saved.
  const preview = useCallback(
    (image: GoalImageLook) =>
      emailing
        ? previewGoalImage(agency, workspace, {
            current: emailing.current,
            target: emailing.target,
            format: emailing.format,
            currency: emailing.currency,
            start: emailing.start,
            supporters: emailing.supporters,
            milestones: emailing.milestones,
            stretch: emailing.stretch,
            image,
          })
        : Promise.reject(new Error('No goal')),
    [agency, workspace, emailing],
  )

  return (
    <>
      <SectionHeader
        title="Goals"
        description={goals.data ? plural(goals.data.length, 'goal') : 'Goals this client’s pop-ups and emails show as a thermometer.'}
        actions={
          <Button variant="brand" onClick={() => setEditing(null)} disabled={!canWrite}>
            <Plus />
            New goal
          </Button>
        }
      />
      {goals.isPending ? (
        <PageLoader />
      ) : goals.error ? (
        <ErrorAlert error={goals.error} />
      ) : goals.data.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Money raised, pledges, sign-ups: a number moving towards a target. Make one here, then add it to a pop-up or an email."
        />
      ) : (
        <GoalTable goals={goals.data} onEdit={setEditing} onEmail={setEmailing} onLinks={setLinking} onDelete={setDeleting} />
      )}

      {!!looks.data?.length && (
        <section className="mt-10">
          <SectionHeader
            title="Saved looks"
            description="Styles to copy onto a pop-up’s goal (its Saved look) or a goal’s email image (Start from a look). Changing a look later changes nothing already styled."
          />
          <SavedLooks kind="goal" looks={looks.data} onDelete={canWrite ? (l) => setDeletingLook(looks.data.find((x) => x.id === l.id) ?? null) : undefined} />
        </section>
      )}

      <GoalDialog
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(undefined)
            save.reset()
          }
        }}
        goal={editing}
        error={save.error}
        isPending={save.isPending}
        onSubmit={(body) =>
          save.mutate(
            { id: editing?.id, body },
            {
              onSuccess: (g) => {
                toast.success(editing ? `Saved “${g.name}”` : `Created “${g.name}”`)
                setEditing(undefined)
              },
            },
          )
        }
      />
      {linking && <GoalLinks agency={agency} workspace={workspace} goal={goals.data?.find((g) => g.id === linking.id) ?? linking} onClose={() => setLinking(null)} />}
      <GoalEmailDialog
        open={!!emailing}
        onOpenChange={(open) => {
          if (!open) {
            setEmailing(null)
            saveImage.reset()
          }
        }}
        goal={emailing}
        preview={preview}
        brand={brand}
        fonts={fonts.data}
        looks={looks.data}
        onSaveLook={
          canWrite
            ? (name, settings) => saveLook.mutateAsync({ body: { kind: 'goal', name, settings } }).then((l) => toast.success(`Saved the look “${l.name}”`))
            : undefined
        }
        error={saveImage.error}
        isPending={saveImage.isPending}
        onSave={(image) =>
          emailing &&
          saveImage.mutate(
            { id: emailing.id, body: { image } },
            {
              onSuccess: (g) => {
                toast.success(`Saved the email image of “${g.name}”`)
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
        title="Delete this goal?"
        description={
          deleting
            ? deleting.used_by.length
              ? `“${deleting.name}” is in ${usedByText(deleting.used_by)}. They will show nothing in its place until you choose another and publish again.`
              : `“${deleting.name}” will be deleted. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete goal"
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
        description={deletingLook ? `“${deletingLook.name}” will no longer be offered. Goals styled with it keep their look.` : undefined}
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

/** A goal's update links and recent changes, wired to the API (GoalLinksDialog draws them). */
function GoalLinks({ agency, workspace, goal, onClose }: { agency: string; workspace: string; goal: Goal; onClose: () => void }) {
  const manager = canManage(useAgency(agency).data?.role)
  const links = useGoalLinks(agency, workspace, goal.id)
  const updates = useGoalUpdates(agency, workspace, goal.id)
  const create = useCreateGoalLink(agency, workspace, goal.id)
  const turnOff = useDeleteGoalLink(agency, workspace, goal.id)
  const restore = useRestoreGoalUpdate(agency, workspace, goal.id)
  const [turningOff, setTurningOff] = useState<GoalLink | null>(null)

  return (
    <>
      <GoalLinksDialog
        open
        onOpenChange={(open) => !open && onClose()}
        goal={goal}
        links={links.data}
        updates={updates.data}
        isLoading={links.isPending || updates.isPending}
        loadError={links.error ?? updates.error}
        canManage={manager}
        created={create.data}
        onCreate={(body) => create.mutate(body)}
        createError={create.error}
        creating={create.isPending}
        onTurnOff={setTurningOff}
        onRestore={(u) =>
          restore.mutate(u.id, {
            onSuccess: () => toast.success(restoreText(u, (n) => goalAmount(n, goal))),
          })
        }
        restoring={restore.isPending ? (restore.variables ?? null) : null}
        actionError={restore.error}
      />
      <ConfirmDialog
        open={!!turningOff}
        onOpenChange={(open) => {
          if (!open) {
            setTurningOff(null)
            turnOff.reset()
          }
        }}
        title="Turn off this link?"
        description={turningOff ? `The link for “${turningOff.name}” stops working at once. Changes made through it stay in the history.` : undefined}
        confirmLabel="Turn off link"
        variant="destructive"
        isPending={turnOff.isPending}
        error={turnOff.error}
        onConfirm={() =>
          turningOff &&
          turnOff.mutate(turningOff.id, {
            onSuccess: () => {
              toast.success(`Turned off the link for “${turningOff.name}”`)
              setTurningOff(null)
            },
          })
        }
      />
    </>
  )
}
