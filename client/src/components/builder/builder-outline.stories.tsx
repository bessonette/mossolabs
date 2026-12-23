import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BuilderOutline, type DragItem } from './builder-outline'
import { scopeOf, treeOf, type Edit } from '@/lib/builder'
import { espTemplateMjmlFixture, templateFixture } from '@/lib/fixtures'

/** Holds the source, the selection and the drag, as the Build view does. */
function Stateful({ src: initial, selected: first = null, kind = 'template' }: { src: string; selected?: number[] | null; kind?: 'template' | 'block' }) {
  const [src, setSrc] = useState(initial)
  const [selected, setSelected] = useState<number[] | null>(first)
  const [drag, setDrag] = useState<DragItem | null>(null)
  const tree = treeOf(src)
  return (
    <BuilderOutline
      className="h-full"
      src={src}
      tree={tree}
      scope={scopeOf(tree, kind)}
      selected={selected}
      onSelect={setSelected}
      onEdit={(e: Edit) => {
        setSrc(e.src)
        setSelected(e.select)
      }}
      drag={drag}
      onDragChange={setDrag}
    />
  )
}

const meta = {
  title: 'Builder/BuilderOutline',
  component: BuilderOutline,
  tags: ['autodocs'],
  args: {
    src: templateFixture.mjml,
    tree: treeOf(templateFixture.mjml),
    scope: scopeOf(treeOf(templateFixture.mjml), 'template'),
    selected: null,
    onSelect: fn(),
    onEdit: fn(),
    drag: null,
    onDragChange: fn(),
  },
  decorators: [(Story) => <div className="h-96 max-w-sm border"><Story /></div>],
} satisfies Meta<typeof BuilderOutline>
export default meta
type Story = StoryObj<typeof meta>

/** The Welcome email. Click a row, use the arrow keys, Alt+arrows to move, drag rows. */
export const Default: Story = { render: () => <Stateful src={templateFixture.mjml} /> }
/** The headline selected: the move and delete buttons apply to it, and its row shows Duplicate (as any row does under the pointer). */
export const Selected: Story = { render: () => <Stateful src={templateFixture.mjml} selected={[0, 0, 1, 0, 1]} /> }
/** Comments and ESP tags are rows in mono; an unknown element shows its tag. */
export const RawAndUnknown: Story = { render: () => <Stateful src={espTemplateMjmlFixture} selected={[0, 0, 2]} /> }
/** A block: its top level. */
export const Block: Story = {
  render: () => <Stateful kind="block" src={'<mj-section>\n  <mj-column>\n    <mj-text>Promo</mj-text>\n  </mj-column>\n</mj-section>\n'} />,
}
export const EmptyBody: Story = { render: () => <Stateful src="<mjml><mj-body></mj-body></mjml>" /> }
/** An email without an mj-body has nothing to outline. */
export const NoBody: Story = { args: { src: '<mjml></mjml>', tree: treeOf('<mjml></mjml>'), scope: null } }
