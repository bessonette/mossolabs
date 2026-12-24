import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, SlidersHorizontal } from 'lucide-react'
import { BuilderOutline, type DragItem } from '@/components/builder/builder-outline'
import { ElementPalette } from '@/components/builder/element-palette'
import { PropertiesPanel } from '@/components/builder/properties-panel'
import { Segmented } from '@/components/segmented'
import type { Asset, Block } from '@/lib/api-client/types'
import { insertNew, scopeOf, treeOf, type BuilderCountdown, type BuilderGoal, type Edit, type NewItem } from '@/lib/builder'
import type { Variables } from '@/lib/mjml'
import { cn } from '@/lib/utils'

export type BuilderPanel = 'properties' | 'add'

const PANELS = [
  { value: 'properties', label: 'Properties', icon: SlidersHorizontal },
  { value: 'add', label: 'Add', icon: Plus },
] as const

export interface VisualBuilderProps {
  /** A template shows its mj-body; a block its top level. */
  kind: 'template' | 'block'
  src: string
  /** Every change: the new source, the new selection, and a key for undo coalescing. */
  onEdit: (edit: Edit, key?: string) => void
  selected: number[] | null
  onSelect: (path: number[] | null) => void
  /**
   * Changes each time the selection is made from outside (a click in the preview): the
   * properties come forward, with the cursor in the element's text when it has one.
   */
  picked?: number
  blocks: readonly Pick<Block, 'id' | 'name' | 'slug' | 'description' | 'mjml'>[]
  assets: readonly Pick<Asset, 'id' | 'name' | 'url' | 'width' | 'height'>[]
  /** The workspace's countdowns: offered in the palette and an image's source field. */
  countdowns?: readonly BuilderCountdown[]
  /** The workspace's goals: offered the same way. */
  goals?: readonly BuilderGoal[]
  variables: Variables
  /** The styles' variables alone (see PropertiesPanel). */
  styleVariables?: Variables
  onShowInCode: (offset: number) => void
  onOpenBlock?: (block: Pick<Block, 'id' | 'slug'>) => void
  agency?: string
  workspace?: string
  defaultPanel?: BuilderPanel
  className?: string
}

/**
 * The Build view: the outline on the left; the selection's properties, or what can be added, on
 * the right. It edits the same MJML text as the code view, one small splice at a time.
 */
export function VisualBuilder({
  kind,
  src,
  onEdit,
  selected,
  onSelect,
  picked = 0,
  blocks,
  assets,
  countdowns,
  goals,
  variables,
  styleVariables,
  onShowInCode,
  onOpenBlock,
  agency,
  workspace,
  defaultPanel = 'properties',
  className,
}: VisualBuilderProps) {
  const [panel, setPanel] = useState<BuilderPanel>(defaultPanel)
  const [drag, setDrag] = useState<DragItem | null>(null)
  const [seenPick, setSeenPick] = useState(picked)
  if (picked !== seenPick) {
    setSeenPick(picked)
    setPanel('properties')
  }
  const side = useRef<HTMLDivElement>(null)
  const firstPick = useRef(picked)
  useEffect(() => {
    if (picked !== firstPick.current) side.current?.querySelector<HTMLElement>('[data-content-field]')?.focus()
  }, [picked])
  const tree = treeOf(src)
  const scope = useMemo(() => scopeOf(tree, kind), [tree, kind])

  const add = (item: NewItem) => {
    if (!scope) return
    onEdit(insertNew(src, tree, scope, selected, item))
    setPanel('properties')
  }

  return (
    <div className={cn('grid h-full min-h-0 grid-rows-2 sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] sm:grid-rows-1', className)}>
      <BuilderOutline
        className="min-h-0 border-b sm:border-r sm:border-b-0"
        src={src}
        tree={tree}
        scope={scope}
        selected={selected}
        onSelect={onSelect}
        onEdit={onEdit}
        drag={drag}
        onDragChange={setDrag}
      />
      <div className="flex min-h-0 flex-col">
        <div className="flex h-9 shrink-0 items-center border-b px-2">
          <Segmented label="Side panel" value={panel} onChange={setPanel} options={PANELS} />
        </div>
        <div ref={side} className="min-h-0 flex-1 overflow-auto">
          {panel === 'add' ? (
            <div role="region" aria-label="Add elements">
              <ElementPalette
                blocks={blocks}
                assets={assets}
                countdowns={countdowns}
                goals={goals}
                onAdd={add}
                onDragStart={(item) => setDrag({ path: null, tag: item.tag, item })}
                onDragEnd={() => setDrag(null)}
                disabled={!scope}
                agency={agency}
                workspace={workspace}
              />
            </div>
          ) : (
            <div role="region" aria-label="Properties">
              <PropertiesPanel
                src={src}
                tree={tree}
                scope={scope}
                selected={selected}
                onEdit={onEdit}
                variables={variables}
                styleVariables={styleVariables}
                blocks={blocks}
                assets={assets}
                countdowns={countdowns}
                goals={goals}
                onShowInCode={onShowInCode}
                onOpenBlock={onOpenBlock}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
