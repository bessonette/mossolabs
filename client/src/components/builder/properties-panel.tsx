import { useMemo, useState } from 'react'
import { Code2, Copy, ExternalLink, Trash2 } from 'lucide-react'
import { ElementIcon } from '@/components/builder/element-icon'
import { BlockField, ChoiceField, ColorField, ContentField, ImageField, LengthField, TextField } from '@/components/builder/property-fields'
import { Button } from '@/components/ui/button'
import type { Asset, Block } from '@/lib/api-client/types'
import {
  BRAND_CLASSES,
  colorVariables,
  countdownRef,
  goalRef,
  duplicateAt,
  lengthVariables,
  otherAttributes,
  pathKey,
  readAttr,
  removeAt,
  treeOf,
  type BuilderCountdown,
  type BuilderGoal,
  type Edit,
  type Scope,
} from '@/lib/builder'
import {
  blockParameters,
  describeNode,
  getAttr,
  includeSlug,
  nodeAt,
  setAttribute,
  setContent,
  specOf,
  type ElementNode,
  type Field,
  type TreeNode,
  type Variables,
} from '@/lib/mjml'
import { cn } from '@/lib/utils'

export interface PropertiesPanelProps {
  src: string
  tree: TreeNode[]
  scope: Scope | null
  selected: number[] | null
  /** A change; `key` names the field, so rapid typing in it is one undo step. */
  onEdit: (edit: Edit, key?: string) => void
  /** The brand's (and overlay's) variables: colour swatches, sizes. */
  variables: Variables
  blocks: readonly Pick<Block, 'id' | 'name' | 'slug' | 'description' | 'mjml'>[]
  /** The styles' variables alone: what a block uses beyond these is a parameter an include can set. Default: `variables`. */
  styleVariables?: Variables
  assets: readonly Pick<Asset, 'id' | 'name' | 'url'>[]
  /** The workspace's countdowns: an image's source can be one (`countdown:slug`). */
  countdowns?: readonly Pick<BuilderCountdown, 'id' | 'name' | 'slug' | 'mode' | 'gif'>[]
  /** The workspace's goals: an image's source can be one (`goal:slug`). */
  goals?: readonly Pick<BuilderGoal, 'id' | 'name' | 'slug' | 'image'>[]
  /** Switch to the code view with the cursor at this offset of the source. */
  onShowInCode: (offset: number) => void
  /** Open a block's editor (an mj-include's "Open block"). */
  onOpenBlock?: (block: Pick<Block, 'id' | 'slug'>) => void
  className?: string
}

const ALIGN_LABELS = { left: 'Left', center: 'Centre', right: 'Right' }
/** Fields that take a full row. */
const WIDE = new Set<Field['type']>(['color', 'image', 'spacing', 'block'])

/**
 * The selected element's settings, from its spec in the catalogue: its content, a control per
 * field, and every other attribute it has as plain text (the panel never hides what is in the
 * source). Each change is one splice of the source; emptying a field removes the attribute.
 */
export function PropertiesPanel({ src, tree, scope, selected, onEdit, variables, styleVariables = variables, blocks, assets, countdowns, goals, onShowInCode, onOpenBlock, className }: PropertiesPanelProps) {
  const node = scope && selected ? nodeAt(tree, selected) : undefined
  if (!node || !selected || !scope) {
    return <p className={cn('p-4 text-sm text-muted-foreground', className)}>Select an element in the outline to edit it.</p>
  }
  const key = pathKey(selected)
  const run = (edit: Edit | null) => edit && onEdit(edit)
  const { label } = describeNode(src, node)

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-2">
        <ElementIcon node={node} />
        <h3 className="font-medium">{label}</h3>
        {node.kind === 'element' && <span className="font-mono text-xs text-muted-foreground">{node.tag}</span>}
        <div className="ml-auto flex items-center">
          <Button variant="ghost" size="xs" onClick={() => run(duplicateAt(src, tree, scope, selected))}>
            <Copy />
            Duplicate
          </Button>
          <Button variant="ghost" size="xs" onClick={() => run(removeAt(src, tree, scope, selected))}>
            <Trash2 />
            Delete
          </Button>
          <Button variant="ghost" size="xs" onClick={() => onShowInCode(node.start)}>
            <Code2 />
            Show in code
          </Button>
        </div>
      </div>
      {node.kind === 'raw' ? (
        <div className="grid gap-3 p-3">
          <p className="text-sm text-muted-foreground">
            {node.what === 'comment' ? 'A comment.' : 'Text the builder does not edit, such as an ESP tag.'} Move or delete it here; change it in code.
          </p>
          <pre tabIndex={0} aria-label="Source text" className="max-h-60 overflow-auto border bg-muted p-2 font-mono text-xs whitespace-pre-wrap">{src.slice(node.start, node.end)}</pre>
          <div>
            <Button variant="outline" size="sm" onClick={() => onShowInCode(node.start)}>
              <Code2 />
              Edit in code
            </Button>
          </div>
        </div>
      ) : (
        <ElementFields
          key={key}
          src={src}
          node={node}
          selected={selected}
          onEdit={onEdit}
          variables={variables}
          styleVariables={styleVariables}
          blocks={blocks}
          assets={assets}
          countdowns={countdowns}
          goals={goals}
          onOpenBlock={onOpenBlock}
        />
      )}
    </div>
  )
}

type FieldsProps = Pick<PropertiesPanelProps, 'src' | 'onEdit' | 'variables' | 'blocks' | 'assets' | 'countdowns' | 'goals' | 'onOpenBlock'> & {
  styleVariables: Variables
  node: ElementNode
  selected: number[]
}

function ElementFields({ src, node, selected, onEdit, variables, styleVariables, blocks, assets, countdowns, goals, onOpenBlock }: FieldsProps) {
  const spec = specOf(node.tag)
  const key = pathKey(selected)
  // Attributes without a control stay listed once seen, even when emptied (so the field being typed in stays).
  const [seen, setSeen] = useState<string[]>([])
  const included = node.tag === 'mj-include' ? blocks.find((b) => b.slug === includeSlug(getAttr(node, 'path') ?? '')) : undefined
  // What the included block takes: each is an attribute of this include.
  const parameters = useMemo(() => (included ? blockParameters(included.mjml, blocks, styleVariables) : []), [included, blocks, styleVariables])
  const others = useMemo(
    () => [...new Set([...otherAttributes(node, spec), ...seen])].filter((name) => !parameters.some((p) => p.name === name)),
    [node, spec, seen, parameters],
  )
  const colors = useMemo(() => colorVariables(variables), [variables])

  const value = (name: string) => readAttr(getAttr(node, name))
  const setAttr = (name: string, v: string) =>
    onEdit({ src: setAttribute(src, node, name, v === '' ? null : v), select: selected }, `attr:${key}:${name}`)

  // A countdown or a goal as an image's source brings the width it is drawn for (and its name as
  // the alt text when there is none), as the palette's tag does: else the column's width stretches it.
  const setImage = (name: string, v: string) => {
    const src_ = node.tag === 'mj-image' && name === 'src'
    const countdown = src_ ? countdowns?.find((c) => c.mode === 'deadline' && countdownRef(c.slug) === v) : undefined
    const goal = src_ ? goals?.find((g) => goalRef(g.slug) === v) : undefined
    const drawn = countdown ? { name: countdown.name, width: countdown.gif.width } : goal ? { name: goal.name, width: goal.image.width } : null
    if (!drawn) return setAttr(name, v)
    const values: [string, string][] = [['src', v], ['width', `${drawn.width}px`]]
    if (!value('alt')) values.push(['alt', drawn.name])
    let out = src
    for (const [attr, val] of values) out = setAttribute(out, nodeAt(treeOf(out), selected) as ElementNode, attr, val)
    onEdit({ src: out, select: selected }, `attr:${key}:${name}`)
  }

  const control = (field: Field) => {
    const props = { label: field.label, value: value(field.name), onChange: (v: string) => (field.type === 'image' ? setImage(field.name, v) : setAttr(field.name, v)), placeholder: field.placeholder }
    switch (field.type) {
      case 'color':
        return <ColorField {...props} colors={colors} />
      case 'size':
      case 'spacing':
        return <LengthField {...props} options={lengthVariables(variables, field)} />
      case 'class':
        return <ChoiceField {...props} options={BRAND_CLASSES} />
      case 'image':
        return <ImageField {...props} assets={assets} countdowns={countdowns} goals={goals} />
      case 'block':
        return <BlockField {...props} blocks={blocks} />
      case 'align':
        return <ChoiceField {...props} options={['left', 'center', 'right']} labels={ALIGN_LABELS} />
      case 'select':
        return <ChoiceField {...props} options={field.options ?? []} />
      case 'url':
        return <TextField {...props} type="url" mono />
      default:
        return <TextField {...props} />
    }
  }

  return (
    <div className="grid gap-4 p-3">
      {node.tag === 'mj-include' && (
        <div className="flex items-start gap-3 border p-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{included?.name ?? 'No such block'}</p>
            <p className="text-xs text-muted-foreground">
              {included ? (included.description ?? 'A block of this client. Edit it in its own editor.') : `"${getAttr(node, 'path') ?? ''}" is not a block of this client.`}
            </p>
          </div>
          {included && onOpenBlock && (
            <Button variant="outline" size="sm" onClick={() => onOpenBlock(included)}>
              <ExternalLink />
              Open block
            </Button>
          )}
        </div>
      )}
      {spec?.content && (
        <ContentField
          label={spec.content.label}
          multiline={spec.content.multiline}
          value={node.content ? src.slice(node.content.start, node.content.end) : ''}
          onChange={(v) => onEdit({ src: setContent(src, node, v), select: selected }, `content:${key}`)}
        />
      )}
      {spec && spec.fields.length > 0 && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-3">
          {spec.fields.map((f) => (
            <div key={f.name} className={cn('min-w-0', WIDE.has(f.type) && 'col-span-2')}>
              {control(f)}
            </div>
          ))}
        </div>
      )}
      {parameters.length > 0 && (
        <section aria-labelledby={`parameters-${key}`} className="grid gap-3">
          <div>
            <h4 id={`parameters-${key}`} className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
              Parameters
            </h4>
            <p className="text-xs text-muted-foreground">Values for this use of the block. Left empty, one comes from the email’s variables.</p>
          </div>
          <div className="grid gap-3">
            {parameters.map((p) => (
              <TextField
                key={p.name}
                label={p.name}
                mono
                value={value(p.name)}
                placeholder={Object.hasOwn(variables, p.name) ? variables[p.name] : p.fallback ? 'The block’s default' : 'Not set'}
                onChange={(v) => setAttr(p.name, v)}
              />
            ))}
          </div>
        </section>
      )}
      {others.length > 0 && (
        <section aria-labelledby={`others-${key}`} className="grid gap-3">
          <h4 id={`others-${key}`} className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
            {spec ? 'Other attributes' : 'Attributes'}
          </h4>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            {others.map((name) => (
              <TextField
                key={name}
                label={name}
                mono
                value={value(name)}
                onChange={(v) => {
                  if (!seen.includes(name)) setSeen((s) => [...s, name])
                  setAttr(name, v)
                }}
              />
            ))}
          </div>
        </section>
      )}
      {!spec && others.length === 0 && <p className="text-sm text-muted-foreground">The builder does not know this element. Edit it in code.</p>}
    </div>
  )
}
