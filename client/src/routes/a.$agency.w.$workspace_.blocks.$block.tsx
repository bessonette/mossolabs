import { useMemo, useRef, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { BlockDetails } from '@/components/builder/block-details'
import { CodeEditor, type CodeEditorHandle } from '@/components/builder/code-editor'
import { EditorFrame } from '@/components/builder/editor-frame'
import { EditorToolbar } from '@/components/builder/editor-toolbar'
import { EditorUnavailable } from '@/components/builder/editor-unavailable'
import { EmailPreview } from '@/components/builder/email-preview'
import { SampleData } from '@/components/builder/sample-data'
import { ExportMenu } from '@/components/builder/export-menu'
import { InsertBlockMenu } from '@/components/builder/insert-block-menu'
import { InsertImageMenu } from '@/components/builder/insert-image-menu'
import { IssuesPanel } from '@/components/builder/issues-panel'
import { SourcePane } from '@/components/builder/source-pane'
import { UnsavedChangesDialog } from '@/components/builder/unsaved-changes-dialog'
import { VisualBuilder } from '@/components/builder/visual-builder'
import { NativeSelect } from '@/components/ui/native-select'
import { useAssets, type Asset } from '@/hooks/useAssets'
import { useBlock, useBlocks, useUpdateBlock, type Block, type UpdateBlockBody } from '@/hooks/useBlocks'
import { useSaveShortcut, useUnsavedChangesGuard } from '@/hooks/useEditorGuards'
import { usePreview } from '@/hooks/usePreview'
import { useStyles, type Style } from '@/hooks/useStyles'
import { useVisualBuilder } from '@/hooks/useVisualBuilder'
import { useUpdatePreviewData, useWorkspace, type Workspace } from '@/hooks/useWorkspaces'
import { isApiError } from '@/lib/api'
import { previewAssetUrls, previewCountdownUrls, previewGoalUrls, withBuildMarks } from '@/lib/builder'
import { useCountdowns, useGoals, type Countdown, type Goal } from '@/hooks/useLiveElements'
import { errorMessage } from '@/lib/errors'
import { applyPreviewData, detectTags, includedSlugs, resolveSettings, toVariables, unsetVariables, variableUses } from '@/lib/mjml'

export const Route = createFileRoute('/a/$agency/w/$workspace_/blocks/$block')({
  staticData: { fullHeight: true },
  component: BlockEditorPage,
})

function BlockEditorPage() {
  const { agency, workspace, block: id } = Route.useParams()
  const block = useBlock(agency, workspace, Number(id))
  const blocks = useBlocks(agency, workspace)
  const styles = useStyles(agency, workspace)
  const assets = useAssets(agency, workspace)
  const ws = useWorkspace(agency, workspace)
  // Not waited for: without them a countdown in the block is only a warning.
  const countdowns = useCountdowns(agency, workspace)
  const goals = useGoals(agency, workspace)

  const back = (
    <Link to="/a/$agency/w/$workspace/blocks" params={{ agency, workspace }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Blocks
    </Link>
  )

  const error = block.error ?? blocks.error ?? styles.error ?? assets.error ?? ws.error
  if (error || !block.data || !blocks.data || !styles.data || !assets.data || !ws.data) return <EditorUnavailable what="Block" back={back} error={error} />
  return (
    <BlockEditor
      key={block.data.id}
      agency={agency}
      workspace={workspace}
      block={block.data}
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

/** The block's fields as edited; its MJML lives in useVisualBuilder (with its undo history). */
type Draft = { name: string; description: string }

function changesOf(draft: Draft, mjml: string, saved: Block): UpdateBlockBody {
  const out: UpdateBlockBody = {}
  if (draft.name !== saved.name) out.name = draft.name.trim()
  if ((draft.description || null) !== saved.description) out.description = draft.description || null
  if (mjml !== saved.mjml) out.mjml = mjml
  return out
}

function BlockEditor({
  agency,
  workspace,
  block,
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
  block: Block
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
  const [draft, setDraft] = useState<Draft>(() => ({ name: block.name, description: block.description ?? '' }))
  // Preview only: which overlay to look at the block with. Not saved; a block has no style of its own.
  const [overlayId, setOverlayId] = useState('')
  const editor = useRef<CodeEditorHandle>(null)
  const builder = useVisualBuilder({ initial: block.mjml, kind: 'block', editor, blocks })
  const update = useUpdateBlock(agency, workspace, block.id)
  const navigate = useNavigate()

  const changes = changesOf(draft, builder.mjml, block)
  const dirty = Object.keys(changes).length > 0
  const save = () => {
    if (!dirty || update.isPending) return
    update.mutate(changes, { onError: (e) => toast.error(errorMessage(e)) })
  }
  useSaveShortcut(save)
  const blocker = useUnsavedChangesGuard(dirty)

  const brand = useMemo(() => styles.find((s) => s.is_base) ?? null, [styles])
  const overlays = useMemo(() => styles.filter((s) => !s.is_base), [styles])
  const overlay = useMemo(() => overlays.find((s) => String(s.id) === overlayId) ?? null, [overlays, overlayId])
  // The other blocks as saved, this one as it is being edited (so a block it includes that includes it back is caught).
  const withDraft = useMemo(() => blocks.map((b) => (b.id === block.id ? { ...b, mjml: builder.mjml } : b)), [blocks, block.id, builder.mjml])
  const usedBy = useMemo(() => blocks.filter((b) => b.id !== block.id && includedSlugs(b.mjml).includes(block.slug)), [blocks, block])
  // In the editor, images are the clean signed links; the export picks its own URLs.
  const images = useMemo(() => previewAssetUrls(assets), [assets])
  const countdownUrls = useMemo(() => previewCountdownUrls(countdowns), [countdowns])
  const goalUrls = useMemo(() => previewGoalUrls(goals), [goals])
  const source = useMemo(
    () => ({ mjml: builder.mjml, blocks: withDraft, brand, overlay, assets: images, countdowns: countdownUrls, goals: goalUrls }),
    [builder.mjml, withDraft, brand, overlay, images, countdownUrls, goalUrls],
  )
  const variables = useMemo(() => toVariables(resolveSettings(brand?.settings, overlay?.settings)), [brand, overlay])
  const otherBlocks = useMemo(() => blocks.filter((b) => b.id !== block.id), [blocks, block.id])
  const setImageHost = () =>
    void navigate({ to: '/a/$agency/w/$workspace/images', params: { agency, workspace }, hash: 'image-host' })
  // In Build the preview knows its elements (click to select) and outlines the selection; the export uses `source` as it is.
  const building = builder.view === 'build'
  const preview = usePreview(useMemo(() => (building ? withBuildMarks(source, 'block', builder.selected) : source), [source, building, builder.selected]))
  // What only an email can give it. Not an issue here: the block is not the one to set them.
  const expects = useMemo(() => unsetVariables(variableUses(builder.mjml, withDraft), [], variables).map((u) => u.name), [builder.mjml, withDraft, variables])
  const issues = useMemo(() => preview.issues.filter((i) => !i.variable || !expects.includes(i.variable)), [preview.issues, expects])
  const [sample, setSample] = useState(true)
  const savePreviewData = useUpdatePreviewData(agency, workspace)
  // Sample values stand in for the ESP's tags in the preview only.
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
            nameLabel="Block name"
            nameError={fieldError('name')}
            status={update.isPending ? 'saving' : dirty ? 'dirty' : 'saved'}
            onSave={save}
            actions={
              <>
                <InsertBlockMenu blocks={otherBlocks} onInsert={builder.insertSnippet} />
                <InsertImageMenu assets={assets} agency={agency} workspace={workspace} onInsert={builder.insertSnippet} />
                <ExportMenu source={source} name={draft.name} assets={assets} imageBaseUrl={imageBaseUrl} countdowns={countdownsLoaded ? countdowns : null} goals={goalsLoaded ? goals : null} onSetImageHost={setImageHost} />
              </>
            }
          />
        }
        details={
          <BlockDetails
            slug={block.slug}
            description={draft.description}
            onDescriptionChange={(v) => set('description', v)}
            descriptionError={fieldError('description')}
            usedBy={usedBy}
            expects={expects}
          />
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
                kind="block"
                src={builder.mjml}
                onEdit={builder.edit}
                selected={builder.selected}
                onSelect={builder.setSelected}
                picked={builder.picked}
                blocks={otherBlocks}
                assets={assets}
                countdowns={countdowns}
                goals={goals}
                variables={variables}
                onShowInCode={(offset) => builder.showInCode({ offset })}
                onOpenBlock={(b) => void navigate({ to: '/a/$agency/w/$workspace/blocks/$block', params: { agency, workspace, block: String(b.id) } })}
                agency={agency}
                workspace={workspace}
              />
            }
          />
        }
        below={<IssuesPanel issues={issues} onSelect={(line) => builder.showInCode({ line })} />}
        preview={
          <EmailPreview
            onPick={building ? builder.pick : undefined}
            html={shownHtml}
            compiling={preview.compiling}
            actions={
              <>
                <SampleData
                  data={previewData}
                  on={sample}
                  onToggle={setSample}
                  detected={detected}
                  onSave={(data) => savePreviewData.mutateAsync(data)}
                  isPending={savePreviewData.isPending}
                  error={savePreviewData.error}
                />
                {overlays.length > 0 && (
                <NativeSelect
                  size="sm"
                  aria-label="Preview with"
                  className="w-40"
                  value={overlayId}
                  onChange={(e) => setOverlayId(e.target.value)}
                  options={[{ value: '', label: 'Brand only' }, ...overlays.map((s) => ({ value: String(s.id), label: s.name }))]}
                />
                )}
              </>
            }
          />
        }
      />
      <UnsavedChangesDialog open={blocker.status === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </>
  )
}
