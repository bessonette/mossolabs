import { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { EditorToolbar } from '@/components/builder/editor-toolbar'
import { EditorUnavailable } from '@/components/builder/editor-unavailable'
import { UnsavedChangesDialog } from '@/components/builder/unsaved-changes-dialog'
import { PopupEditor } from '@/components/popups/popup-editor'
import { NativeSelect } from '@/components/ui/native-select'
import { useSaveShortcut, useUnsavedChangesGuard } from '@/hooks/useEditorGuards'
import { usePopup, useUpdatePopup, type Popup, type PopupKind, type UpdatePopupBody } from '@/hooks/usePopups'
import { useStyles, type Style } from '@/hooks/useStyles'
import { isApiError } from '@/lib/api'
import { POPUP_KIND_LABELS, POPUP_KINDS, toOptions } from '@/lib/constants'
import { errorMessage } from '@/lib/errors'
import { popupDefaults, sameDocument, savedForm, type PopupDocument } from '@/lib/popups'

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

/** The pop-up as edited: name and kind here, the document from Puck's onChange. */
type Draft = { name: string; kind: PopupKind; data: PopupDocument }

function changesOf(draft: Draft, saved: Popup): UpdatePopupBody {
  const out: UpdatePopupBody = {}
  // The server trims the name: compare what it will store, or a trailing space stays "unsaved" for ever.
  if (draft.name.trim() !== saved.name) out.name = draft.name.trim()
  if (draft.kind !== saved.kind) out.kind = draft.kind
  if (!sameDocument(draft.data, saved.data)) out.data = savedForm(draft.data)
  return out
}

function PopupEditorScreen({ agency, workspace, popup, styles, back }: { agency: string; workspace: string; popup: Popup; styles: Style[]; back: React.ReactNode }) {
  const [draft, setDraft] = useState<Draft>(() => ({ name: popup.name, kind: popup.kind, data: popup.data }))
  // What Puck was given: it keeps its own working copy, so this must not change while it is mounted.
  const [initial] = useState(popup.data)
  const update = useUpdatePopup(agency, workspace, popup.id)
  const defaults = useMemo(() => popupDefaults(styles.find((s) => s.is_base)?.settings), [styles])

  const changes = changesOf(draft, popup)
  const dirty = Object.keys(changes).length > 0
  const save = () => {
    if (!dirty || update.isPending) return
    update.mutate(changes, { onError: (e) => toast.error(errorMessage(e)) })
  }
  useSaveShortcut(save)
  const blocker = useUnsavedChangesGuard(dirty)
  const fieldError = (f: string) => (isApiError(update.error) ? update.error.fieldError(f) : undefined)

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
        <PopupEditor data={initial} kind={draft.kind} defaults={defaults} onChange={(data) => setDraft((d) => ({ ...d, data }))} />
      </div>
      <UnsavedChangesDialog open={blocker.status === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </>
  )
}
