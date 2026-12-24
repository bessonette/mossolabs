import { useCallback, useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { EditorToolbar } from '@/components/builder/editor-toolbar'
import { EditorUnavailable } from '@/components/builder/editor-unavailable'
import { UnsavedChangesDialog } from '@/components/builder/unsaved-changes-dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DisplayRulesDialog } from '@/components/popups/display-rules-dialog'
import { PopupEditor } from '@/components/popups/popup-editor'
import { PopupStatsPanel, type StatsRange } from '@/components/popups/popup-stats'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PublishControls } from '@/components/popups/publish-controls'
import { NativeSelect } from '@/components/ui/native-select'
import { useAgency, useCanWrite } from '@/hooks/useAgencies'
import { useLooks, useSaveLook, type StoreLookBody } from '@/hooks/useLooks'
import { useFonts } from '@/hooks/useFonts'
import { useSaveShortcut, useUnsavedChangesGuard } from '@/hooks/useEditorGuards'
import { useCountdowns, useGoals } from '@/hooks/useLiveElements'
import { usePopup, usePopupAction, usePopupStats, useUpdatePopup, type Popup, type PopupKind, type PopupRules, type UpdatePopupBody } from '@/hooks/usePopups'
import { useStyles, type Style } from '@/hooks/useStyles'
import { useWorkspace } from '@/hooks/useWorkspaces'
import { isApiError } from '@/lib/api'
import { canManage, POPUP_KIND_LABELS, POPUP_KINDS, toOptions } from '@/lib/constants'
import { plural } from '@/lib/format'
import { errorMessage } from '@/lib/errors'
import { nodes, popupDefaults, sameDocument, savedForm, type PopupDocument } from '@/lib/popups'

export const Route = createFileRoute('/a/$agency/w/$workspace_/popups/$popup')({
  staticData: { fullHeight: true },
  component: PopupEditorPage,
})

function PopupEditorPage() {
  const { agency, workspace, popup: id } = Route.useParams()
  const popup = usePopup(agency, workspace, Number(id))
  const styles = useStyles(agency, workspace)

  const back = (
    <Link to="/a/$agency/w/$workspace/popups" params={{ agency, workspace }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Pop-ups
    </Link>
  )

  const error = popup.error ?? styles.error
  if (error || !popup.data || !styles.data) return <EditorUnavailable what="Pop-up" back={back} error={error} />
  return <PopupEditorScreen key={popup.data.id} agency={agency} workspace={workspace} popup={popup.data} styles={styles.data} back={back} />
}

/** The pop-up as edited: name, kind and display rules here, the document from Puck's onChange. */
type Draft = { name: string; kind: PopupKind; rules: PopupRules; data: PopupDocument }

const sameRules = (a: PopupRules, b: PopupRules) =>
  (Object.keys(a) as (keyof PopupRules)[]).every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]))

function changesOf(draft: Draft, saved: Popup): UpdatePopupBody {
  const out: UpdatePopupBody = {}
  // The server trims the name: compare what it will store, or a trailing space stays "unsaved" for ever.
  if (draft.name.trim() !== saved.name) out.name = draft.name.trim()
  if (draft.kind !== saved.kind) out.kind = draft.kind
  if (!sameRules(draft.rules, saved.rules)) out.rules = draft.rules
  if (!sameDocument(draft.data, saved.data)) out.data = savedForm(draft.data)
  return out
}

function PopupEditorScreen({ agency, workspace, popup, styles, back }: { agency: string; workspace: string; popup: Popup; styles: Style[]; back: React.ReactNode }) {
  const [draft, setDraft] = useState<Draft>(() => ({ name: popup.name, kind: popup.kind, rules: popup.rules, data: popup.data }))
  // What Puck was given: it keeps its own working copy, so this must not change while it is mounted.
  const [initial] = useState(popup.data)
  const update = useUpdatePopup(agency, workspace, popup.id)
  const defaults = useMemo(() => popupDefaults(styles.find((s) => s.is_base)?.settings), [styles])
  // Countdowns and goals as they are now (fetched again when this tab regains focus, e.g. after
  // making one in the tab the picker's link opens).
  const countdowns = useCountdowns(agency, workspace)
  const goals = useGoals(agency, workspace)
  const live = useMemo(() => ({ countdowns: countdowns.data ?? [], goals: goals.data ?? [] }), [countdowns.data, goals.data])
  const manage = useMemo(() => ({ countdowns: `/a/${agency}/w/${workspace}/countdowns`, goals: `/a/${agency}/w/${workspace}/goals` }), [agency, workspace])
  const looks = useLooks(agency, workspace)
  const goalLooks = useLooks(agency, workspace, 'goal')
  const fonts = useFonts(agency, workspace)
  const { mutateAsync: createLook } = useSaveLook(agency, workspace)
  const canWrite = useCanWrite(agency)
  // Stable, so the editor's config (which offers the looks) is not rebuilt on every render.
  const saveLook = useCallback(
    (look: StoreLookBody) => createLook({ body: look }).then((l) => toast.success(`Saved the look “${l.name}”`)),
    [createLook],
  )

  const changes = changesOf(draft, popup)
  const dirty = Object.keys(changes).length > 0
  const save = () => {
    if (!dirty || update.isPending) return
    update.mutate(changes, { onError: (e) => toast.error(errorMessage(e)) })
  }
  useSaveShortcut(save)
  const blocker = useUnsavedChangesGuard(dirty)
  const fieldError = (f: string) => (isApiError(update.error) ? update.error.fieldError(f) : undefined)

  const canPublish = canManage(useAgency(agency).data?.role)
  const domains = useWorkspace(agency, workspace).data?.embed_domains ?? []
  const publish = usePopupAction(agency, workspace, popup.id, 'publish')
  const pause = usePopupAction(agency, workspace, popup.id, 'pause')
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const hasForm = useMemo(() => [...nodes(draft.data.content ?? [])].some((n) => n.type === 'Form'), [draft.data])
  const [statsDays, setStatsDays] = useState<StatsRange>(30)
  const stats = usePopupStats(agency, workspace, popup.id, statsDays, statsOpen)
  const site = domains.length === 0 ? 'the client’s site' : domains.length === 1 ? domains[0] : `${domains[0]} and ${plural(domains.length - 1, 'other domain')}`

  return (
    <>
      <div className="flex min-h-0 flex-col bg-background lg:h-full lg:flex-1">
        <EditorToolbar
          back={back}
          name={draft.name}
          onNameChange={(name) => setDraft((d) => ({ ...d, name }))}
          nameLabel="Pop-up name"
          nameError={fieldError('name')}
          status={update.isPending ? 'saving' : dirty ? 'dirty' : 'saved'}
          onSave={save}
          actions={
            <PublishControls
              popup={popup}
              dirty={dirty}
              canPublish={canPublish}
              onRules={() => setRulesOpen(true)}
              onStats={() => setStatsOpen(true)}
              onPublish={() => setConfirmPublish(true)}
              onPause={() =>
                pause.mutate(undefined, {
                  onSuccess: () => toast.success('Paused. It leaves the site within a minute.'),
                  onError: (e) => toast.error(errorMessage(e)),
                })
              }
              pending={publish.isPending ? 'publish' : pause.isPending ? 'pause' : undefined}
            />
          }
          controls={
            <NativeSelect
              size="sm"
              aria-label="Kind"
              className="w-36"
              value={draft.kind}
              onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as PopupKind }))}
              options={toOptions(POPUP_KINDS, POPUP_KIND_LABELS)}
            />
          }
        />
        <PopupEditor
          data={initial}
          kind={draft.kind}
          defaults={defaults}
          live={live}
          manage={manage}
          looks={looks.data}
          goalLooks={goalLooks.data}
          onSaveLook={canWrite ? saveLook : undefined}
          fonts={fonts.data}
          onChange={(data) => setDraft((d) => ({ ...d, data }))}
        />
      </div>
      <Dialog open={statsOpen} onOpenChange={setStatsOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Stats</DialogTitle>
            <DialogDescription>“{popup.name}” on the client’s site.</DialogDescription>
          </DialogHeader>
          <PopupStatsPanel stats={stats.data} days={statsDays} onDaysChange={setStatsDays} isPending={stats.isPending} error={stats.error} hasForm={hasForm} />
          {hasForm && (
            <Link to="/a/$agency/w/$workspace/signups" params={{ agency, workspace }} search={{ popup: popup.id }} className="text-sm underline underline-offset-4">
              See this pop-up’s sign-ups
            </Link>
          )}
        </DialogContent>
      </Dialog>
      <DisplayRulesDialog
        open={rulesOpen}
        onOpenChange={setRulesOpen}
        rules={draft.rules}
        onApply={(rules) => {
          setDraft((d) => ({ ...d, rules }))
          setRulesOpen(false)
        }}
      />
      <ConfirmDialog
        open={confirmPublish}
        onOpenChange={(open) => {
          setConfirmPublish(open)
          if (!open) publish.reset()
        }}
        title={popup.status === 'live' ? 'Publish the changes?' : `Publish “${popup.name}”?`}
        description={`It goes on ${site} within a minute, for every visitor its display rules match.`}
        confirmLabel="Publish"
        isPending={publish.isPending}
        error={publish.error}
        onConfirm={() =>
          publish.mutate(undefined, {
            onSuccess: (p) => {
              setConfirmPublish(false)
              toast.success(`Published version ${p.version}`)
            },
          })
        }
      />
      <UnsavedChangesDialog open={blocker.status === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </>
  )
}
