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
import { ExportMenu } from '@/components/builder/export-menu'
import { InsertBlockMenu } from '@/components/builder/insert-block-menu'
import { InsertImageMenu } from '@/components/builder/insert-image-menu'
import { IssuesPanel } from '@/components/builder/issues-panel'
import { UnsavedChangesDialog } from '@/components/builder/unsaved-changes-dialog'
import { NativeSelect } from '@/components/ui/native-select'
import { useAssets, type Asset } from '@/hooks/useAssets'
import { useBlock, useBlocks, useUpdateBlock, type Block, type UpdateBlockBody } from '@/hooks/useBlocks'
import { useSaveShortcut, useUnsavedChangesGuard } from '@/hooks/useEditorGuards'
import { usePreview } from '@/hooks/usePreview'
import { useStyles, type Style } from '@/hooks/useStyles'
import { useWorkspace, type Workspace } from '@/hooks/useWorkspaces'
import { isApiError } from '@/lib/api'
import { previewAssetUrls } from '@/lib/builder'
import { errorMessage } from '@/lib/errors'
import { includedSlugs } from '@/lib/mjml'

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
      imageBaseUrl={ws.data.image_base_url}
      back={back}
    />
  )
}

type Draft = { name: string; description: string; mjml: string }

function changesOf(draft: Draft, saved: Block): UpdateBlockBody {
  const out: UpdateBlockBody = {}
  if (draft.name !== saved.name) out.name = draft.name.trim()
  if ((draft.description || null) !== saved.description) out.description = draft.description || null
  if (draft.mjml !== saved.mjml) out.mjml = draft.mjml
  return out
}

function BlockEditor({
  agency,
  workspace,
  block,
  blocks,
  styles,
  assets,
  imageBaseUrl,
  back,
}: {
  agency: string
  workspace: string
  block: Block
  blocks: Block[]
  styles: Style[]
  assets: Asset[]
  imageBaseUrl: Workspace['image_base_url']
  back: React.ReactNode
}) {
  const [draft, setDraft] = useState<Draft>(() => ({ name: block.name, description: block.description ?? '', mjml: block.mjml }))
  // Preview only: which overlay to look at the block with. Not saved; a block has no style of its own.
  const [overlayId, setOverlayId] = useState('')
  const editor = useRef<CodeEditorHandle>(null)
  const update = useUpdateBlock(agency, workspace, block.id)
  const navigate = useNavigate()

  const changes = changesOf(draft, block)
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
  const withDraft = useMemo(() => blocks.map((b) => (b.id === block.id ? { ...b, mjml: draft.mjml } : b)), [blocks, block.id, draft.mjml])
  const usedBy = useMemo(() => blocks.filter((b) => b.id !== block.id && includedSlugs(b.mjml).includes(block.slug)), [blocks, block])
  // In the editor, images are the clean signed links; the export picks its own URLs.
  const images = useMemo(() => previewAssetUrls(assets), [assets])
  const source = useMemo(
    () => ({ mjml: draft.mjml, blocks: withDraft, brand, overlay, assets: images }),
    [draft.mjml, withDraft, brand, overlay, images],
  )
  const setImageHost = () =>
    void navigate({ to: '/a/$agency/w/$workspace/images', params: { agency, workspace }, hash: 'image-host' })
  const preview = usePreview(source)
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
                <InsertBlockMenu blocks={blocks.filter((b) => b.id !== block.id)} onInsert={(tag) => editor.current?.insert(tag)} />
                <InsertImageMenu assets={assets} agency={agency} workspace={workspace} onInsert={(tag) => editor.current?.insert(tag)} />
                <ExportMenu source={source} name={draft.name} assets={assets} imageBaseUrl={imageBaseUrl} onSetImageHost={setImageHost} />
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
          />
        }
        code={<CodeEditor ref={editor} value={draft.mjml} onChange={(v) => set('mjml', v)} language="mjml" label="MJML" />}
        below={<IssuesPanel issues={preview.issues} onSelect={(line) => editor.current?.goToLine(line)} />}
        preview={
          <EmailPreview
            html={preview.html}
            compiling={preview.compiling}
            actions={
              overlays.length > 0 && (
                <NativeSelect
                  size="sm"
                  aria-label="Preview with"
                  className="w-40"
                  value={overlayId}
                  onChange={(e) => setOverlayId(e.target.value)}
                  options={[{ value: '', label: 'Brand only' }, ...overlays.map((s) => ({ value: String(s.id), label: s.name }))]}
                />
              )
            }
          />
        }
      />
      <UnsavedChangesDialog open={blocker.status === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </>
  )
}
