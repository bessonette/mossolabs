import { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { CodeEditor } from '@/components/builder/code-editor'
import { EditorFrame } from '@/components/builder/editor-frame'
import { EditorToolbar } from '@/components/builder/editor-toolbar'
import { EditorUnavailable } from '@/components/builder/editor-unavailable'
import { EmailPreview } from '@/components/builder/email-preview'
import { IssuesPanel } from '@/components/builder/issues-panel'
import { StyleSettingsForm } from '@/components/builder/style-settings-form'
import { UnsavedChangesDialog } from '@/components/builder/unsaved-changes-dialog'
import { VariablesList } from '@/components/builder/variables-list'
import { Segmented } from '@/components/segmented'
import { Badge } from '@/components/ui/badge'
import { NativeSelect } from '@/components/ui/native-select'
import { useAssets, type Asset } from '@/hooks/useAssets'
import { useBlocks, type Block } from '@/hooks/useBlocks'
import { useSaveShortcut, useUnsavedChangesGuard } from '@/hooks/useEditorGuards'
import { usePreview } from '@/hooks/usePreview'
import { useStyle, useStyles, useUpdateStyle, type Style, type UpdateStyleBody } from '@/hooks/useStyles'
import { useTemplate, useTemplates, type TemplateSummary } from '@/hooks/useTemplates'
import { isApiError } from '@/lib/api'
import { previewAssetUrls, sameSettings } from '@/lib/builder'
import { errorMessage } from '@/lib/errors'
import { resolveSettings, STYLE_SAMPLE, toVariables } from '@/lib/mjml'

export const Route = createFileRoute('/a/$agency/w/$workspace_/styles/$style')({
  staticData: { fullHeight: true },
  component: StyleEditorPage,
})

function StyleEditorPage() {
  const { agency, workspace, style: id } = Route.useParams()
  const style = useStyle(agency, workspace, Number(id))
  const styles = useStyles(agency, workspace)
  const blocks = useBlocks(agency, workspace)
  const templates = useTemplates(agency, workspace)
  const assets = useAssets(agency, workspace)

  const back = (
    <Link to="/a/$agency/w/$workspace/styles" params={{ agency, workspace }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Styles
    </Link>
  )

  const error = style.error ?? styles.error ?? blocks.error ?? templates.error ?? assets.error
  if (error || !style.data || !styles.data || !blocks.data || !templates.data || !assets.data) {
    return <EditorUnavailable what="Style" back={back} error={error} />
  }
  return (
    <StyleEditor
      key={style.data.id}
      agency={agency}
      workspace={workspace}
      style={style.data}
      brand={style.data.is_base ? null : (styles.data.find((s) => s.is_base) ?? null)}
      blocks={blocks.data}
      templates={templates.data}
      assets={assets.data}
      back={back}
    />
  )
}

type Draft = Pick<Style, 'name' | 'settings' | 'css'>
type Pane = 'settings' | 'css' | 'variables'

const PANES = [
  { value: 'settings', label: 'Settings' },
  { value: 'css', label: 'CSS' },
  { value: 'variables', label: 'Variables' },
] as const

function changesOf(draft: Draft, saved: Style): UpdateStyleBody {
  const out: UpdateStyleBody = {}
  if (draft.name !== saved.name) out.name = draft.name.trim()
  if (draft.css !== saved.css) out.css = draft.css || null
  // `settings`, when sent, replaces the whole object: send all of it.
  if (!sameSettings(draft.settings, saved.settings)) out.settings = draft.settings
  return out
}

function StyleEditor({
  agency,
  workspace,
  style,
  brand,
  blocks,
  templates,
  assets,
  back,
}: {
  agency: string
  workspace: string
  style: Style
  /** The workspace's brand style, when `style` is an overlay; null when `style` is the brand. */
  brand: Style | null
  blocks: Block[]
  templates: TemplateSummary[]
  assets: Asset[]
  back: React.ReactNode
}) {
  const [draft, setDraft] = useState<Draft>(() => ({ name: style.name, settings: style.settings, css: style.css ?? '' }))
  const [pane, setPane] = useState<Pane>('settings')
  const [previewId, setPreviewId] = useState('')
  const update = useUpdateStyle(agency, workspace, style.id)
  const sample = useTemplate(agency, workspace, previewId ? Number(previewId) : null)

  const changes = changesOf(draft, style)
  const dirty = Object.keys(changes).length > 0
  const save = () => {
    if (!dirty || update.isPending) return
    update.mutate(changes, { onError: (e) => toast.error(errorMessage(e)) })
  }
  useSaveShortcut(save)
  const blocker = useUnsavedChangesGuard(dirty)

  // Editing the brand: the brand alone, as it is being edited. Editing an overlay: the saved brand + this overlay.
  const own = useMemo(() => ({ settings: draft.settings, css: draft.css }), [draft.settings, draft.css])
  const inherited = useMemo(() => (brand ? resolveSettings(brand.settings) : resolveSettings()), [brand])
  const variables = useMemo(
    () => toVariables(brand ? resolveSettings(brand.settings, draft.settings) : resolveSettings(draft.settings)),
    [brand, draft.settings],
  )

  const previewTemplate = previewId ? sample.data : undefined
  // The CSS can use url(asset:…) too: clean signed links in the preview.
  const images = useMemo(() => previewAssetUrls(assets), [assets])
  const source = useMemo(
    () => ({
      mjml: previewTemplate?.mjml ?? STYLE_SAMPLE,
      subject: previewTemplate?.subject,
      preheader: previewTemplate?.preheader,
      blocks,
      brand: brand ?? own,
      overlay: brand ? own : null,
      assets: images,
    }),
    [previewTemplate, blocks, brand, own, images],
  )
  const preview = usePreview(source)
  const issues = useMemo(() => preview.issues.map((i) => ({ ...i, line: undefined })), [preview.issues])
  const apiError = isApiError(update.error) ? update.error : undefined

  return (
    <>
      <EditorFrame
        className="lg:flex-1"
        toolbar={
          <EditorToolbar
            back={back}
            name={draft.name}
            onNameChange={(name) => setDraft((d) => ({ ...d, name }))}
            nameLabel="Style name"
            nameError={apiError?.fieldError('name')}
            status={update.isPending ? 'saving' : dirty ? 'dirty' : 'saved'}
            onSave={save}
            controls={
              <Badge variant={brand ? 'outline' : 'secondary'}>{brand ? 'Overlay' : 'Brand'}</Badge>
            }
          />
        }
        code={
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex h-11 shrink-0 items-center border-b px-3">
              <Segmented label="Edit" value={pane} onChange={setPane} options={PANES} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {pane === 'settings' ? (
                <StyleSettingsForm
                  className="p-4"
                  value={draft.settings}
                  onChange={(settings) => setDraft((d) => ({ ...d, settings }))}
                  inherited={inherited}
                  overlay={!!brand}
                  error={update.error}
                />
              ) : pane === 'css' ? (
                <CodeEditor value={draft.css ?? ''} onChange={(css) => setDraft((d) => ({ ...d, css }))} language="css" label="CSS" />
              ) : (
                <VariablesList className="p-4" variables={variables} />
              )}
            </div>
          </div>
        }
        below={
          <>
            {apiError?.fieldError('css') && <p className="border-t px-3 py-2 text-sm text-destructive">{apiError.fieldError('css')}</p>}
            {/* Lines would point into the previewed MJML, not at anything editable here: messages only. */}
            <IssuesPanel issues={issues} />
          </>
        }
        preview={
          <EmailPreview
            html={preview.html}
            compiling={preview.compiling || (!!previewId && sample.isPending)}
            actions={
              <NativeSelect
                size="sm"
                aria-label="Preview"
                className="w-48"
                value={previewId}
                onChange={(e) => setPreviewId(e.target.value)}
                options={[{ value: '', label: 'Style sample' }, ...templates.map((t) => ({ value: String(t.id), label: t.name }))]}
              />
            }
          />
        }
      />
      <UnsavedChangesDialog open={blocker.status === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </>
  )
}
