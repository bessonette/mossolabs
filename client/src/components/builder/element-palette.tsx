import { useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Gauge, Timer } from 'lucide-react'
import { ElementIcon } from '@/components/builder/element-icon'
import type { Asset, Block } from '@/lib/api-client/types'
import { blockItem, countdownTag, emailCountdowns, goalTag, imageTag, type BuilderCountdown, type BuilderGoal, type NewItem } from '@/lib/builder'
import { countdownEnded, countdownSummary, goalSummary } from '@/lib/live-elements'
import { ELEMENTS } from '@/lib/mjml'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface ElementPaletteProps {
  blocks: readonly Pick<Block, 'id' | 'name' | 'slug' | 'description' | 'mjml'>[]
  assets: readonly Pick<Asset, 'id' | 'name' | 'url' | 'width' | 'height'>[]
  /** The workspace's countdowns; those to a deadline are offered as email images. */
  countdowns?: readonly BuilderCountdown[]
  /** The workspace's goals, offered as email images. */
  goals?: readonly BuilderGoal[]
  /** For the "ended" note; when the palette opened by default. */
  now?: number
  /** Add it where the selection says (the builder picks the place). */
  onAdd: (item: NewItem) => void
  /** Dragging an item onto the outline. */
  onDragStart?: (item: NewItem) => void
  onDragEnd?: () => void
  /** Nothing can be added (a template without an mj-body). */
  disabled?: boolean
  /** For the links to the Images, Countdowns and Goals pages when there are none. */
  agency?: string
  workspace?: string
  className?: string
}

const GROUPS = [
  { group: 'layout', title: 'Layout' },
  { group: 'content', title: 'Content' },
] as const

function Item({
  item,
  label,
  description,
  icon,
  props,
}: {
  item: NewItem
  label: string
  description: string
  icon: React.ReactNode
  props: Pick<ElementPaletteProps, 'onAdd' | 'onDragStart' | 'onDragEnd' | 'disabled'>
}) {
  return (
    <li>
      <button
        type="button"
        disabled={props.disabled}
        draggable={!props.disabled}
        onClick={() => props.onAdd(item)}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'copy'
          e.dataTransfer.setData('text/plain', item.snippet)
          props.onDragStart?.(item)
        }}
        onDragEnd={() => props.onDragEnd?.()}
        className={cn(
          'flex w-full items-start gap-2.5 px-3 py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          'disabled:pointer-events-none disabled:opacity-50',
        )}
      >
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center overflow-hidden border bg-background">{icon}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {label}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {description}
          </span>
        </span>
      </button>
    </li>
  )
}

function Group({ title, children, empty }: { title: string; children: React.ReactNode; empty?: React.ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="py-2">
      <h3 id={id} className="px-3 pb-1 font-mono text-xs tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {empty || <ul>{children}</ul>}
    </section>
  )
}

const NO_COUNTDOWNS: readonly BuilderCountdown[] = []
const NO_GOALS: readonly BuilderGoal[] = []

/**
 * What can be added: the standard elements (layout, content), the workspace's blocks, its
 * images, its countdowns (to a deadline: an evergreen one cannot be in an email) and its goals. Click one
 * to add it next to the selection, or drag it onto the outline.
 */
export function ElementPalette({ blocks, assets, countdowns = NO_COUNTDOWNS, goals = NO_GOALS, now, onAdd, onDragStart, onDragEnd, disabled, agency, workspace, className }: ElementPaletteProps) {
  const props = { onAdd, onDragStart, onDragEnd, disabled }
  const [opened] = useState(() => Date.now())
  const at = now ?? opened
  const timed = emailCountdowns(countdowns)
  return (
    <div className={cn('divide-y', className)}>
      {GROUPS.map(({ group, title }) => (
        <Group key={group} title={title}>
          {ELEMENTS.filter((e) => e.palette && e.group === group).map((e) => (
            <Item key={e.tag} item={{ tag: e.tag, snippet: e.snippet }} label={e.label} description={e.description} icon={<ElementIcon tag={e.tag} />} props={props} />
          ))}
        </Group>
      ))}
      <Group title="Blocks" empty={blocks.length === 0 && <p className="px-3 py-1 text-sm text-muted-foreground">No blocks for this client yet.</p>}>
        {blocks.map((b) => (
          <Item
            key={b.id}
            item={blockItem(b)}
            label={b.name}
            description={b.description ?? b.slug}
            icon={<ElementIcon tag="mj-include" />}
            props={props}
          />
        ))}
      </Group>
      <Group
        title="Images"
        empty={
          assets.length === 0 && (
            <p className="px-3 py-1 text-sm text-muted-foreground">
              No images for this client yet.{' '}
              {agency && workspace && (
                <Link to="/a/$agency/w/$workspace/images" params={{ agency, workspace }} className="underline underline-offset-4 hover:text-foreground">
                  Upload images
                </Link>
              )}
            </p>
          )
        }
      >
        {assets.map((a) => (
          <Item
            key={a.id}
            item={{ tag: 'mj-image', snippet: imageTag(a.name) }}
            label={a.name}
            description={`${fmtNum(a.width)} × ${fmtNum(a.height)}`}
            icon={<img src={a.url} alt="" className="max-h-full max-w-full object-contain" />}
            props={props}
          />
        ))}
      </Group>
      <Group
        title="Countdowns"
        empty={
          timed.length === 0 && (
            <p className="px-3 py-1 text-sm text-muted-foreground">
              No countdowns to a deadline for this client yet.{' '}
              {agency && workspace && (
                <Link to="/a/$agency/w/$workspace/countdowns" params={{ agency, workspace }} className="underline underline-offset-4 hover:text-foreground">
                  Make one
                </Link>
              )}
            </p>
          )
        }
      >
        {timed.map((c) => (
          <Item
            key={c.id}
            item={{ tag: 'mj-image', snippet: countdownTag(c) }}
            label={c.name}
            description={countdownEnded(c, at) ? `Ended · ${c.slug}` : countdownSummary(c, at)}
            icon={<Timer className="size-4" aria-hidden />}
            props={props}
          />
        ))}
      </Group>
      <Group
        title="Goals"
        empty={
          goals.length === 0 && (
            <p className="px-3 py-1 text-sm text-muted-foreground">
              No goals for this client yet.{' '}
              {agency && workspace && (
                <Link to="/a/$agency/w/$workspace/goals" params={{ agency, workspace }} className="underline underline-offset-4 hover:text-foreground">
                  Make one
                </Link>
              )}
            </p>
          )
        }
      >
        {goals.map((g) => (
          <Item
            key={g.id}
            item={{ tag: 'mj-image', snippet: goalTag(g) }}
            label={g.name}
            description={goalSummary(g)}
            icon={<Gauge className="size-4" aria-hidden />}
            props={props}
          />
        ))}
      </Group>
    </div>
  )
}
