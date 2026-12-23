import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Copy, Trash2 } from 'lucide-react'
import { ElementIcon } from '@/components/builder/element-icon'
import { Button } from '@/components/ui/button'
import {
  dropTarget,
  duplicateAt,
  insertAtTarget,
  move,
  moveStep,
  pathKey,
  removeAt,
  rootNodes,
  samePath,
  visibleRows,
  type DropTarget,
  type DropZone,
  type Edit,
  type NewItem,
  type Scope,
} from '@/lib/builder'
import { describeNode, nodeAt, type TreeNode } from '@/lib/mjml'
import { cn } from '@/lib/utils'

/** What is being dragged: a row of the outline, or a new item from the palette. */
export type DragItem = { path: number[]; tag: string | null } | { path: null; tag: string; item: NewItem }

export interface BuilderOutlineProps {
  src: string
  tree: TreeNode[]
  /** Null: a template without an mj-body (nothing to show). */
  scope: Scope | null
  selected: number[] | null
  onSelect: (path: number[] | null) => void
  /** Every change: the new source and the new selection. */
  onEdit: (edit: Edit) => void
  /** The drag in progress (shared with the palette, so its items can be dropped here). */
  drag: DragItem | null
  onDragChange: (drag: DragItem | null) => void
  className?: string
}

const tagOf = (n: TreeNode) => (n.kind === 'element' ? n.tag : null)
const INDENT = 14

/** Where in a row the pointer is, as the drop zones to try in order. */
function zonesAt(e: React.DragEvent<HTMLElement>, row: { container: boolean; expanded: boolean | null }): DropZone[] {
  const r = e.currentTarget.getBoundingClientRect()
  const y = (e.clientY - r.top) / Math.max(1, r.height)
  const half: DropZone = y < 0.5 ? 'before' : 'after'
  if (!row.container) return [half]
  // An open container: its children are the rows below, so its lower part means "inside, at the end".
  if (row.expanded) return y < 0.3 ? ['before'] : ['inside']
  return y < 0.25 ? ['before'] : y > 0.75 ? ['after'] : ['inside', half]
}

/**
 * The email as a tree: select, reorder and re-parent its elements. Arrow keys move the selection,
 * Alt+arrows move the element, Delete removes it, Ctrl/Cmd+D duplicates it; the same moves are
 * on the toolbar, each row has its own Duplicate button, and rows (and palette items) can be dragged. Comments, ESP tags and other text
 * are rows too, in mono: they move and delete, but are edited in code.
 */
export function BuilderOutline({ src, tree, scope, selected, onSelect, onEdit, drag, onDragChange, className }: BuilderOutlineProps) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [indicator, setIndicator] = useState<{ key: string; zone: DropZone | 'end' } | null>(null)
  const treeRef = useRef<HTMLDivElement>(null)
  const focusSelected = useRef(false)
  const labelId = useId()

  const roots = useMemo(() => (scope ? rootNodes(tree, scope) : []), [tree, scope])
  // The selection's ancestors are always open.
  const open = useMemo(() => {
    if (!selected) return collapsed
    const s = new Set(collapsed)
    for (let i = 1; i < selected.length; i++) s.delete(pathKey(selected.slice(0, i)))
    return s
  }, [collapsed, selected])
  const rows = useMemo(() => visibleRows(roots, open), [roots, open])
  const selectedIndex = rows.findIndex((r) => samePath(r.node.path, selected))
  const selectedKey = selected ? pathKey(selected) : ''

  const actions = useMemo(() => {
    if (!scope || !selected) return { up: null, down: null, duplicate: null, remove: null }
    return {
      up: moveStep(src, tree, scope, selected, -1),
      down: moveStep(src, tree, scope, selected, 1),
      duplicate: duplicateAt(src, tree, scope, selected),
      remove: removeAt(src, tree, scope, selected),
    }
  }, [src, tree, scope, selected])

  useEffect(() => {
    const el = treeRef.current?.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"]')
    if (!el) return
    el.scrollIntoView?.({ block: 'nearest' })
    if (focusSelected.current) el.focus()
    focusSelected.current = false
  }, [selectedKey])

  const run = (edit: Edit | null, focus = false) => {
    if (!edit) return
    focusSelected.current = focus
    onEdit(edit)
  }
  const toggle = (key: string) =>
    setCollapsed((c) => {
      const next = new Set(c)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const onKeyDown = (e: React.KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey
    const row = rows[selectedIndex]
    const go = (i: number) => {
      const r = rows[Math.max(0, Math.min(rows.length - 1, i))]
      if (!r) return
      focusSelected.current = true
      onSelect([...r.node.path])
    }
    let handled = true
    if (e.altKey && e.key === 'ArrowUp') run(actions.up, true)
    else if (e.altKey && e.key === 'ArrowDown') run(actions.down, true)
    else if (e.key === 'ArrowDown') go(selectedIndex + 1)
    else if (e.key === 'ArrowUp') go(selectedIndex < 0 ? 0 : selectedIndex - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(rows.length - 1)
    else if (e.key === 'ArrowRight' && row) {
      if (row.expanded === false) toggle(pathKey(row.node.path))
      else if (row.expanded) go(selectedIndex + 1)
    } else if (e.key === 'ArrowLeft' && row) {
      if (row.expanded) toggle(pathKey(row.node.path))
      else if (row.level > 1) go(rows.findIndex((r) => samePath(r.node.path, row.node.path.slice(0, -1))))
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && !mod) run(actions.remove, true)
    else if (mod && !e.shiftKey && e.key.toLowerCase() === 'd') run(actions.duplicate, true)
    else handled = false
    if (handled) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const finish = (target: DropTarget | null) => {
    setIndicator(null)
    onDragChange(null)
    if (!target || !drag) return
    if (drag.path) {
      const node = nodeAt(tree, drag.path)
      if (node) run(move(src, tree, node, target.parent, target.index))
    } else {
      run(insertAtTarget(src, tree, target, drag.item))
    }
  }
  const zoneFor = (e: React.DragEvent<HTMLElement>, row: RowShape, path: number[]) =>
    drag && scope ? zonesAt(e, row).find((z) => dropTarget(tree, scope, drag, path, z)) : undefined
  const endTarget = drag && scope ? dropTarget(tree, scope, drag, 'end', 'after') : null
  const shown = drag ? indicator : null

  // Rows only re-render when what they show changes (not on every keystroke elsewhere): they get
  // plain values and one stable set of handlers that reads the latest state.
  const latest = useRef<RowHandlers | null>(null)
  useLayoutEffect(() => {
    latest.current = {
      select: (key) => onSelect(pathOf(key)),
      toggle,
      duplicate: (key) => scope && run(duplicateAt(src, tree, scope, pathOf(key))),
      dragStart: (key, label, e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', label)
        const node = nodeAt(tree, pathOf(key))
        if (node) onDragChange({ path: pathOf(key), tag: tagOf(node) })
      },
      dragEnd: () => finish(null),
      dragOver: (key, row, e) => {
        const z = zoneFor(e, row, pathOf(key))
        if (!z) return setIndicator(null)
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = drag?.path ? 'move' : 'copy'
        if (shown?.key !== key || shown.zone !== z) setIndicator({ key, zone: z })
      },
      drop: (key, row, e) => {
        e.preventDefault()
        e.stopPropagation()
        const z = zoneFor(e, row, pathOf(key))
        finish(z && drag && scope ? dropTarget(tree, scope, drag, pathOf(key), z) : null)
      },
    }
  })
  const handlers = useMemo<RowHandlers>(
    () => ({
      select: (...a) => latest.current?.select(...a),
      toggle: (...a) => latest.current?.toggle(...a),
      duplicate: (...a) => latest.current?.duplicate(...a),
      dragStart: (...a) => latest.current?.dragStart(...a),
      dragEnd: () => latest.current?.dragEnd(),
      dragOver: (...a) => latest.current?.dragOver(...a),
      drop: (...a) => latest.current?.drop(...a),
    }),
    [],
  )

  if (!scope) {
    return (
      <div className={cn('p-4 text-sm text-muted-foreground', className)}>
        This email has no <code className="font-mono">&lt;mj-body&gt;</code>. Add one in the code view to build it here.
      </div>
    )
  }

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="flex h-9 shrink-0 items-center gap-0.5 border-b px-2">
        <span id={labelId} className="mr-auto font-mono text-xs tracking-wide text-muted-foreground uppercase">
          Outline
        </span>
        <Button variant="ghost" size="icon-xs" aria-label="Move up" title="Move up (Alt+↑)" disabled={!actions.up} onClick={() => run(actions.up)}>
          <ArrowUp />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label="Move down" title="Move down (Alt+↓)" disabled={!actions.down} onClick={() => run(actions.down)}>
          <ArrowDown />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label="Duplicate" title="Duplicate (Ctrl+D)" disabled={!actions.duplicate} onClick={() => run(actions.duplicate)}>
          <Copy />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label="Delete" title="Delete (Delete)" disabled={!actions.remove} onClick={() => run(actions.remove)}>
          <Trash2 />
        </Button>
      </div>
      <div
        className="flex min-h-0 flex-1 flex-col overflow-auto py-1"
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIndicator(null)
        }}
      >
        <div ref={treeRef} role="tree" aria-labelledby={labelId} onKeyDown={onKeyDown}>
          {rows.map((row, i) => {
            const { node } = row
            const key = pathKey(node.path)
            const { label, detail } = describeNode(src, node)
            return (
              <Row
                key={key}
                pathKey={key}
                level={row.level}
                posinset={row.posinset}
                setsize={row.setsize}
                expanded={row.expanded}
                container={row.container}
                tag={node.kind === 'element' ? node.tag : undefined}
                raw={node.kind === 'raw' ? node.what : undefined}
                label={label}
                detail={detail}
                selected={i === selectedIndex}
                tabbable={i === selectedIndex || (selectedIndex < 0 && i === 0)}
                zone={shown?.key === key && shown.zone !== 'end' ? shown.zone : null}
                dragging={!!drag?.path && samePath(drag.path, node.path)}
                handlers={handlers}
              />
            )
          })}
        </div>
        <div
          className={cn('relative min-h-10 flex-1', rows.length === 0 && 'flex items-start justify-center p-4 text-center text-sm text-muted-foreground')}
          onDragOver={(e) => {
            if (!endTarget) return
            e.preventDefault()
            e.dataTransfer.dropEffect = drag?.path ? 'move' : 'copy'
            if (shown?.key !== 'end') setIndicator({ key: 'end', zone: 'end' })
          }}
          onDrop={(e) => {
            e.preventDefault()
            finish(endTarget)
          }}
          onClick={() => onSelect(null)}
        >
          {shown?.key === 'end' && <span aria-hidden className="pointer-events-none absolute inset-x-1 top-0 h-0.5 bg-primary" />}
          {rows.length === 0 && 'Nothing here yet. Add an element from the Add panel.'}
        </div>
      </div>
    </div>
  )
}

const pathOf = (key: string) => (key ? key.split('.').map(Number) : [])

type RowShape = { container: boolean; expanded: boolean | null }

interface RowHandlers {
  select: (key: string) => void
  toggle: (key: string) => void
  duplicate: (key: string) => void
  dragStart: (key: string, label: string, e: React.DragEvent<HTMLElement>) => void
  dragEnd: () => void
  dragOver: (key: string, row: RowShape, e: React.DragEvent<HTMLElement>) => void
  drop: (key: string, row: RowShape, e: React.DragEvent<HTMLElement>) => void
}

type RowProps = RowShape & {
  pathKey: string
  level: number
  posinset: number
  setsize: number
  tag?: string
  raw?: 'comment' | 'text'
  label: string
  detail: string
  selected: boolean
  tabbable: boolean
  zone: DropZone | null
  dragging: boolean
  handlers: RowHandlers
}

const Row = memo(function Row({ pathKey: key, level, posinset, setsize, expanded, container, tag, raw, label, detail, selected, tabbable, zone, dragging, handlers }: RowProps) {
  const indent = 4 + (level - 1) * INDENT
  const shape = { container, expanded }
  return (
    <div
      role="treeitem"
      aria-level={level}
      aria-posinset={posinset}
      aria-setsize={setsize}
      aria-selected={selected}
      aria-expanded={expanded ?? undefined}
      tabIndex={tabbable ? 0 : -1}
      draggable
      onClick={() => handlers.select(key)}
      onDragStart={(e) => handlers.dragStart(key, label, e)}
      onDragEnd={handlers.dragEnd}
      onDragOver={(e) => handlers.dragOver(key, shape, e)}
      onDrop={(e) => handlers.drop(key, shape, e)}
      className={cn(
        'group relative flex h-7 cursor-default items-center gap-1.5 pr-1 text-sm outline-none select-none',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        selected ? 'bg-secondary text-foreground before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-foreground' : 'hover:bg-accent',
        zone === 'inside' && 'ring-2 ring-primary ring-inset',
        dragging && 'opacity-50',
      )}
      style={{ paddingLeft: indent }}
    >
      {(zone === 'before' || zone === 'after') && (
        <span
          aria-hidden
          className={cn('pointer-events-none absolute right-0 h-0.5 bg-primary', zone === 'before' ? '-top-px' : '-bottom-px')}
          style={{ left: indent }}
        />
      )}
      <span
        aria-hidden
        className={cn('flex size-4 shrink-0 items-center justify-center text-muted-foreground', expanded !== null && 'hover:text-foreground')}
        onClick={(e) => {
          if (expanded === null) return
          e.stopPropagation()
          handlers.toggle(key)
        }}
      >
        {expanded !== null && <ChevronRight className={cn('size-3.5 transition-transform', expanded && 'rotate-90')} />}
      </span>
      <ElementIcon tag={tag} raw={raw} className={raw ? 'text-muted-foreground' : 'text-foreground/80'} />
      {raw ? (
        <>
          <span className="shrink-0 font-mono text-xs text-muted-foreground">{label}</span>
          <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{detail}</span>
        </>
      ) : (
        <>
          <span className={cn('shrink-0', label.startsWith('mj-') ? 'font-mono text-xs' : 'font-medium')}>{label}</span>
          {detail && <span className="min-w-0 truncate text-muted-foreground">{detail}</span>}
        </>
      )}
      {/* On the row itself, for the mouse; the keyboard has Ctrl+D and the toolbar. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Duplicate ${label}`}
        title="Duplicate (Ctrl+D)"
        onClick={(e) => {
          e.stopPropagation()
          handlers.duplicate(key)
        }}
        className={cn(
          'ml-auto size-6 shrink-0 items-center justify-center text-muted-foreground hover:bg-background hover:text-foreground',
          selected ? 'flex' : 'hidden group-hover:flex',
        )}
      >
        <Copy className="size-3.5" aria-hidden />
      </button>
    </div>
  )
})
