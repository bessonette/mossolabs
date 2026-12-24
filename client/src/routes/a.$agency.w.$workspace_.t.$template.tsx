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
import { QaPanel } from '@/components/builder/qa-panel'
import { SampleData } from '@/components/builder/sample-data'
import { SourcePane } from '@/components/builder/source-pane'
import { TemplateDetails } from '@/components/builder/template-details'
import { TemplateUtm } from '@/components/builder/template-utm'
import { TemplateVariables } from '@/components/builder/template-variables'
import { UnsavedChangesDialog } from '@/components/builder/unsaved-changes-dialog'
import { VisualBuilder } from '@/components/builder/visual-builder'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { useAssets, type Asset } from '@/hooks/useAssets'
import { useBlocks, type Block } from '@/hooks/useBlocks'
import { useSaveShortcut, useUnsavedChangesGuard } from '@/hooks/useEditorGuards'
import { usePreview } from '@/hooks/usePreview'
import { useCheckLinks, type LinkCheck } from '@/hooks/useLinkChecks'
import { useQaReport } from '@/hooks/useQa'
import { useIgnoredWords } from '@/hooks/useSpelling'
import { useStyles, type Style } from '@/hooks/useStyles'
import { useTemplate, useUpdateTemplate, type Template, type UpdateTemplateBody } from '@/hooks/useTemplates'
import { useVisualBuilder } from '@/hooks/useVisualBuilder'
import { useUpdatePreviewData, useWorkspace, type Workspace } from '@/hooks/useWorkspaces'
import { isApiError } from '@/lib/api'
import { checkSpelling, downloadFile, fileName, previewAssetUrls, previewCountdownUrls, previewGoalUrls, withBuildMarks, type CountdownLinks, type GoalLinks } from '@/lib/builder'
import { useCountdowns, useGoals, type Countdown, type Goal } from '@/hooks/useLiveElements'
import { errorMessage } from '@/lib/errors'
import { plural } from '@/lib/format'
import { resolveSettings, toVariables, UTM_KEYS, applyPreviewData, detectTags, unsetVariables, variableProblem, variableUses, withEmailVariables, type AssembleInput, type EmailVariable, type Utm } from '@/lib/mjml'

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
  // Not waited for: without them a countdown in the email is only a warning.
  const countdowns = useCountdowns(agency, workspace)
  const goals = useGoals(agency, workspace)

  const back = (
    <Link to="/a/$agency/w/$workspace/emails" params={{ agency, workspace }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Emails
    </Link>
  )

  const error = template.error ?? blocks.error ?? styles.error ?? assets.error ?? ws.error
  if (error || !template.data || !blocks.data || !styles.data || !assets.data || !ws.data) return <EditorUnavailable what="Email" back={back} error={error} />
  return (
    <TemplateEditor
      key={template.data.id}
      agency={agency}
      workspace={workspace}
      template={template.data}
      blocks={blocks.data}
      styles={styles.data}
      assets={assets.data}
      countdowns={countdowns.data ?? NO_COUNTDOWNS}
      countdownsLoaded={!!countdowns.data}
      goals={goals.data ?? NO_GOALS}
      goalsLoaded={!!goals.data}
      imageBaseUrl={ws.data.image_base_url}
      previewData={ws.data.preview_data}
      back={back}
    />
  )
}

const NO_COUNTDOWNS: readonly Countdown[] = []
const NO_GOALS: readonly Goal[] = []

/** The template's fields as edited; its MJML lives in useVisualBuilder (with its undo history). */
type Draft = { name: string; subject: string; preheader: string; style_id: number | null; variables: readonly EmailVariable[]; utm: Utm }

const draftOf = (t: Template): Draft => ({
  name: t.name,
  subject: t.subject ?? '',
  preheader: t.preheader ?? '',
  style_id: t.style_id,
  variables: t.variables,
  utm: t.utm,
})

/** The parameters that have a value, as the API keeps them. */
const setUtm = (utm: Utm) => UTM_KEYS.flatMap((k) => (utm[k]?.trim() ? [`${k}=${utm[k]!.trim()}`] : [])).join('&')

/** The variables that are saved and rendered: a row still without a name is not one yet. */
const named = (variables: readonly EmailVariable[]) => variables.filter((v) => v.name.trim() !== '')
const sameVariables = (a: readonly EmailVariable[], b: readonly EmailVariable[]) =>
  a.length === b.length && a.every((v, i) => v.name === b[i].name && v.value === b[i].value)

/** Only what differs from the saved template (PATCH sends only what changes). */
function changesOf(draft: Draft, mjml: string, saved: Template): UpdateTemplateBody {
  const out: UpdateTemplateBody = {}
  if (draft.name !== saved.name) out.name = draft.name.trim()
  if ((draft.subject || null) !== saved.subject) out.subject = draft.subject || null
  if ((draft.preheader || null) !== saved.preheader) out.preheader = draft.preheader || null
  if (mjml !== saved.mjml) out.mjml = mjml
  if (draft.style_id !== saved.style_id) out.style_id = draft.style_id
  if (!sameVariables(named(draft.variables), saved.variables)) out.variables = named(draft.variables)
  // The whole set: a cleared parameter is sent as null.
  if (setUtm(draft.utm) !== setUtm(saved.utm)) out.utm = Object.fromEntries(UTM_KEYS.map((k) => [k, draft.utm[k]?.trim() || null]))
  return out
}

function TemplateEditor({
  agency,
  workspace,
  template,
  blocks,
  styles,
  assets,
  countdowns,
  countdownsLoaded,
  goals,
  goalsLoaded,
  imageBaseUrl,
  previewData,
  back,
}: {
  agency: string
  workspace: string
  template: Template
  blocks: Block[]
  styles: Style[]
  assets: Asset[]
  countdowns: readonly Countdown[]
  /** False while they load (or failed): exports that show one wait for them. */
  countdownsLoaded: boolean
  goals: readonly Goal[]
  goalsLoaded: boolean
  imageBaseUrl: Workspace['image_base_url']
  previewData: Workspace['preview_data']
  back: React.ReactNode
}) {
  const [sample, setSample] = useState(true)
  const savePreviewData = useUpdatePreviewData(agency, workspace)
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
  const countdownUrls = useMemo(() => previewCountdownUrls(countdowns), [countdowns])
  const goalUrls = useMemo(() => previewGoalUrls(goals), [goals])
  // Rows that would be refused (a bad name, a twin) are left out of the render until they are fixed.
  const emailVariables = useMemo(
    () => named(draft.variables).filter((v) => !variableProblem(v, draft.variables.indexOf(v), draft.variables).name),
    [draft.variables],
  )
  const source = useMemo(
    () => ({ mjml: builder.mjml, blocks, brand, overlay, subject: draft.subject, preheader: draft.preheader, variables: emailVariables, utm: draft.utm, assets: images, countdowns: countdownUrls, goals: goalUrls }),
    [builder.mjml, draft.subject, draft.preheader, emailVariables, draft.utm, blocks, brand, overlay, images, countdownUrls, goalUrls],
  )
  const styleVariables = useMemo(() => toVariables(resolveSettings(brand?.settings, overlay?.settings)), [brand, overlay])
  // What Build's fields offer: the styles' variables with the email's own on top.
  const variables = useMemo(() => withEmailVariables(styleVariables, emailVariables), [styleVariables, emailVariables])
  const uses = useMemo(() => variableUses(builder.mjml, blocks), [builder.mjml, blocks])
  const unset = useMemo(() => unsetVariables(uses, emailVariables, styleVariables), [uses, emailVariables, styleVariables])
  const setImageHost = () =>
    void navigate({ to: '/a/$agency/w/$workspace/images', params: { agency, workspace }, hash: 'image-host' })
  // In Build the preview knows its elements (click to select) and outlines the selection; the export uses `source` as it is.
  const building = builder.view === 'build'
  const preview = usePreview(useMemo(() => (building ? withBuildMarks(source, 'template', builder.selected) : source), [source, building, builder.selected]))
  // Sample values stand in for the ESP's tags in the preview only: QA and exports read `source`.
  const shownHtml = useMemo(() => (sample ? applyPreviewData(preview.html, previewData) : preview.html), [sample, preview.html, previewData])
  const detected = useMemo(() => detectTags(preview.html), [preview.html])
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
            nameLabel="Email name"
            nameError={fieldError('name')}
            status={update.isPending ? 'saving' : dirty ? 'dirty' : 'saved'}
            onSave={save}
            controls={
              <>
                <Button variant="ghost" size="sm" onClick={() => setShowDetails((v) => !v)} aria-expanded={showDetails}>
                  Details
                  {unset.length > 0 && <span className="text-destructive">{plural(unset.length, 'variable')} to set</span>}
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
                <ExportMenu source={source} name={draft.name} assets={assets} imageBaseUrl={imageBaseUrl} countdowns={countdownsLoaded ? countdowns : null} goals={goalsLoaded ? goals : null} onSetImageHost={setImageHost} />
              </>
            }
          />
        }
        details={
          showDetails && (
            <div className="flex flex-col gap-3">
              <TemplateDetails
                subject={draft.subject}
                preheader={draft.preheader}
                onSubjectChange={(v) => set('subject', v)}
                onPreheaderChange={(v) => set('preheader', v)}
                subjectError={fieldError('subject')}
                preheaderError={fieldError('preheader')}
              />
              <TemplateVariables
                variables={draft.variables}
                onChange={(v) => set('variables', v)}
                uses={uses}
                styleVariables={styleVariables}
                // The API numbers the rows it was sent: those with a name.
                error={(i, field) => fieldError(`variables.${named(draft.variables).indexOf(draft.variables[i])}.${field}`)}
              />
              <TemplateUtm utm={draft.utm} onChange={(v) => set('utm', v)} error={(key) => fieldError(`utm.${key}`)} />
            </div>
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
                picked={builder.picked}
                blocks={blocks}
                assets={assets}
                countdowns={countdowns}
                goals={goals}
                variables={variables}
                styleVariables={styleVariables}
                onShowInCode={(offset) => builder.showInCode({ offset })}
                onOpenBlock={(b) => void navigate({ to: '/a/$agency/w/$workspace/blocks/$block', params: { agency, workspace, block: String(b.id) } })}
                agency={agency}
                workspace={workspace}
              />
            }
          />
        }
        below={<IssuesPanel issues={preview.issues} onSelect={(line) => builder.showInCode({ line })} />}
        preview={
          <EmailPreview
            onPick={building ? builder.pick : undefined}
            html={shownHtml}
            compiling={preview.compiling}
            actions={
              <SampleData
                data={previewData}
                on={sample}
                onToggle={setSample}
                detected={detected}
                onSave={(data) => savePreviewData.mutateAsync(data)}
                isPending={savePreviewData.isPending}
                error={savePreviewData.error}
              />
            }
            qa={<TemplateQa agency={agency} workspace={workspace} source={source} assets={assets} countdowns={countdowns} goals={goals} imageBaseUrl={imageBaseUrl} name={draft.name} />}
          />
        }
      />
      <UnsavedChangesDialog open={blocker.status === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </>
  )
}

/** The QA view. Mounted only while it shows: it compiles the email as an export would. */
function TemplateQa({
  agency,
  workspace,
  source,
  assets,
  countdowns,
  goals,
  imageBaseUrl,
  name,
}: {
  agency: string
  workspace: string
  source: Omit<AssembleInput, 'keepLines'>
  assets: Asset[]
  countdowns: readonly CountdownLinks[]
  goals: readonly GoalLinks[]
  imageBaseUrl: Workspace['image_base_url']
  name: string
}) {
  const { report } = useQaReport(source, assets, imageBaseUrl, countdowns, goals)
  const checkLinks = useCheckLinks(agency, workspace)
  const [ignored, ignore] = useIgnoredWords(agency, workspace)
  // By address: an answer stays beside its link while the email changes around it.
  const linkChecks = useMemo(() => Object.fromEntries((checkLinks.data ?? []).map((c): [string, LinkCheck] => [c.url, c])), [checkLinks.data])
  return (
    <QaPanel
      report={report}
      onDownloadText={(text) => downloadFile(fileName(name, 'txt'), text, 'text/plain')}
      onCheckLinks={(urls) => checkLinks.mutate(urls)}
      linkChecks={linkChecks}
      checkingLinks={checkLinks.isPending}
      linkCheckError={checkLinks.error ? errorMessage(checkLinks.error) : undefined}
      onCheckSpelling={checkSpelling}
      ignoredWords={ignored}
      onIgnoreWord={ignore}
    />
  )
}
