import { useMemo, useRef, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react'
import { toast } from 'sonner'
import { CodeEditor, type CodeEditorHandle } from '@/components/builder/code-editor'
import { EditorFrame } from '@/components/builder/editor-frame'
import { EditorToolbar } from '@/components/builder/editor-toolbar'
import { EditorUnavailable } from '@/components/builder/editor-unavailable'
import { EmailPreview } from '@/components/builder/email-preview'
import { ExportMenu } from '@/components/builder/export-menu'
import { InsertBlockMenu } from '@/components/builder/insert-block-menu'
import { InsertImageMenu } from '@/components/builder/insert-image-menu'
import { IssuesPanel } from '@/components/builder/issues-panel'
import { SourcePane } from '@/components/builder/source-pane'
import { TemplateDetails } from '@/components/builder/template-details'
import { UnsavedChangesDialog } from '@/components/builder/unsaved-changes-dialog'
import { VisualBuilder } from '@/components/builder/visual-builder'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { useAssets, type Asset } from '@/hooks/useAssets'
import { useBlocks, type Block } from '@/hooks/useBlocks'
import { useSaveShortcut, useUnsavedChangesGuard } from '@/hooks/useEditorGuards'
import { usePreview } from '@/hooks/usePreview'
import { useStyles, type Style } from '@/hooks/useStyles'
import { useTemplate, useUpdateTemplate, type Template, type UpdateTemplateBody } from '@/hooks/useTemplates'
import { useVisualBuilder } from '@/hooks/useVisualBuilder'
import { useWorkspace, type Workspace } from '@/hooks/useWorkspaces'
import { isApiError } from '@/lib/api'
import { previewAssetUrls, withSelection } from '@/lib/builder'
import { errorMessage } from '@/lib/errors'
import { resolveSettings, toVariables } from '@/lib/mjml'

export const Route = createFileRoute('/a/$agency/w/$workspace_/t/$template')({
  staticData: { fullHeight: true },
  component: TemplateEditorPage,
})

function TemplateEditorPage() {
  const { agency, workspace, template: id } = Route.useParams()
  const template = useTemplate(agency, workspace, Number(id))
  const blocks = useBlocks(agency, workspace)
  const styles = useStyles(agency, workspace)
  const assets = useAssets(agency, workspace)
  const ws = useWorkspace(agency, workspace)

  const back = (
    <Link to="/a/$agency/w/$workspace" params={{ agency, workspace }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Templates
    </Link>
  )

  const error = template.error ?? blocks.error ?? styles.error ?? assets.error ?? ws.error
  if (error || !template.data || !blocks.data || !styles.data || !assets.data || !ws.data) return <EditorUnavailable what="Template" back={back} error={error} />
  return (
    <TemplateEditor
      key={template.data.id}
      agency={agency}
      workspace={workspace}
      template={template.data}
      blocks={blocks.data}
      styles={styles.data}
      assets={assets.data}
      imageBaseUrl={ws.data.image_base_url}
      back={back}
    />
  )
}

/** The template's fields as edited; its MJML lives in useVisualBuilder (with its undo history). */
type Draft = { name: string; subject: string; preheader: string; style_id: number | null }

const draftOf = (t: Template): Draft => ({
  name: t.name,
  subject: t.subject ?? '',
  preheader: t.preheader ?? '',
  style_id: t.style_id,
})

/** Only what differs from the saved template (PATCH sends only what changes). */
function changesOf(draft: Draft, mjml: string, saved: Template): UpdateTemplateBody {
  const out: UpdateTemplateBody = {}
  if (draft.name !== saved.name) out.name = draft.name.trim()
  if ((draft.subject || null) !== saved.subject) out.subject = draft.subject || null
  if ((draft.preheader || null) !== saved.preheader) out.preheader = draft.preheader || null
  if (mjml !== saved.mjml) out.mjml = mjml
  if (draft.style_id !== saved.style_id) out.style_id = draft.style_id
  return out
}

function TemplateEditor({
  agency,
  workspace,
  template,
  blocks,
  styles,
  assets,
  imageBaseUrl,
  back,
}: {
  agency: string
  workspace: string
  template: Template
  blocks: Block[]
  styles: Style[]
  assets: Asset[]
  imageBaseUrl: Workspace['image_base_url']
  back: React.ReactNode
}) {
  const [draft, setDraft] = useState(() => draftOf(template))
  const [showDetails, setShowDetails] = useState(false)
  const editor = useRef<CodeEditorHandle>(null)
  const builder = useVisualBuilder({ initial: template.mjml, kind: 'template', editor, blocks })
  const update = useUpdateTemplate(agency, workspace, template.id)
  const navigate = useNavigate()

  const changes = changesOf(draft, builder.mjml, template)
  const dirty = Object.keys(changes).length > 0
  const save = () => {
    if (!dirty || update.isPending) return
    update.mutate(changes, { onError: (e) => toast.error(errorMessage(e)) })
  }
  useSaveShortcut(save)
  const blocker = useUnsavedChangesGuard(dirty)

  const brand = useMemo(() => styles.find((s) => s.is_base) ?? null, [styles])
  const overlays = useMemo(() => styles.filter((s) => !s.is_base), [styles])
  const overlay = useMemo(() => overlays.find((s) => s.id === draft.style_id) ?? null, [overlays, draft.style_id])
  // In the editor, images are the clean signed links; the export picks its own URLs.
  const images = useMemo(() => previewAssetUrls(assets), [assets])
  const source = useMemo(
    () => ({ mjml: builder.mjml, blocks, brand, overlay, subject: draft.subject, preheader: draft.preheader, assets: images }),
    [builder.mjml, draft.subject, draft.preheader, blocks, brand, overlay, images],
  )
  const variables = useMemo(() => toVariables(resolveSettings(brand?.settings, overlay?.settings)), [brand, overlay])
  const setImageHost = () =>
    void navigate({ to: '/a/$agency/w/$workspace/images', params: { agency, workspace }, hash: 'image-host' })
  // The preview outlines the Build selection; the export uses `source` as it is.
  const preview = usePreview(useMemo(() => withSelection(source, builder.highlighted), [source, builder.highlighted]))
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const fieldError = (f: string) => (isApiError(update.error) ? update.error.fieldError(f) : undefined)

  return (
    <>
      <EditorFrame
        className="lg:flex-1"
        toolbar={
          <EditorToolbar
            back={back}
            name={draft.name}
            onNameChange={(v) => set('name', v)}
            nameLabel="Template name"
            nameError={fieldError('name')}
            status={update.isPending ? 'saving' : dirty ? 'dirty' : 'saved'}
            onSave={save}
            controls={
              <>
                <Button variant="ghost" size="sm" onClick={() => setShowDetails((v) => !v)} aria-expanded={showDetails}>
                  Details
                  {showDetails ? <ChevronUp /> : <ChevronDown />}
                </Button>
                <NativeSelect
                  size="sm"
                  aria-label="Overlay"
                  className="w-40"
                  value={draft.style_id === null ? '' : String(draft.style_id)}
                  onChange={(e) => set('style_id', e.target.value ? Number(e.target.value) : null)}
                  options={[{ value: '', label: 'Brand only' }, ...overlays.map((s) => ({ value: String(s.id), label: s.name }))]}
                />
              </>
            }
            actions={
              <>
                <InsertBlockMenu blocks={blocks} onInsert={builder.insertSnippet} />
                <InsertImageMenu assets={assets} agency={agency} workspace={workspace} onInsert={builder.insertSnippet} />
                <ExportMenu source={source} name={draft.name} assets={assets} imageBaseUrl={imageBaseUrl} onSetImageHost={setImageHost} />
              </>
            }
          />
        }
        details={
          showDetails && (
            <TemplateDetails
              subject={draft.subject}
              preheader={draft.preheader}
              onSubjectChange={(v) => set('subject', v)}
              onPreheaderChange={(v) => set('preheader', v)}
              subjectError={fieldError('subject')}
              preheaderError={fieldError('preheader')}
            />
          )
        }
        code={
          <SourcePane
            view={builder.view}
            onViewChange={builder.setView}
            canUndo={builder.canUndo}
            canRedo={builder.canRedo}
            onUndo={builder.undo}
            onRedo={builder.redo}
            code={<CodeEditor ref={editor} value={builder.mjml} onChange={(v) => builder.change(v, 'code')} language="mjml" label="MJML" />}
            build={
              <VisualBuilder
                kind="template"
                src={builder.mjml}
                onEdit={builder.edit}
                selected={builder.selected}
                onSelect={builder.setSelected}
                blocks={blocks}
                assets={assets}
                variables={variables}
                onShowInCode={(offset) => builder.showInCode({ offset })}
                onOpenBlock={(b) => void navigate({ to: '/a/$agency/w/$workspace/blocks/$block', params: { agency, workspace, block: String(b.id) } })}
                agency={agency}
                workspace={workspace}
              />
            }
          />
        }
        below={<IssuesPanel issues={preview.issues} onSelect={(line) => builder.showInCode({ line })} />}
        preview={<EmailPreview html={preview.html} compiling={preview.compiling} />}
      />
      <UnsavedChangesDialog open={blocker.status === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </>
  )
}
