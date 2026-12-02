import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { PropertiesPanel } from './properties-panel'
import { scopeOf, treeOf } from '@/lib/builder'
import { assetsFixture, blocksFixture, brandStyleFixture, espTemplateMjmlFixture, templateFixture } from '@/lib/fixtures'
import { resolveSettings, toVariables } from '@/lib/mjml'

const variables = toVariables(resolveSettings(brandStyleFixture.settings))

/** Edits a copy of the source, so the fields can be used. */
function Stateful({ src: initial, selected }: { src: string; selected: number[] }) {
  const [src, setSrc] = useState(initial)
  const tree = treeOf(src)
  return (
    <PropertiesPanel
      src={src}
      tree={tree}
      scope={scopeOf(tree, 'template')}
      selected={selected}
      onEdit={(e) => setSrc(e.src)}
      variables={variables}
      blocks={blocksFixture}
      assets={assetsFixture}
      onShowInCode={fn()}
      onOpenBlock={fn()}
    />
  )
}

const tree = treeOf(templateFixture.mjml)
const meta = {
  title: 'Builder/PropertiesPanel',
  component: PropertiesPanel,
  tags: ['autodocs'],
  args: {
    src: templateFixture.mjml,
    tree,
    scope: scopeOf(tree, 'template'),
    selected: null,
    onEdit: fn(),
    variables,
    blocks: blocksFixture,
    assets: assetsFixture,
    onShowInCode: fn(),
    onOpenBlock: fn(),
  },
  decorators: [(Story) => <div className="max-w-sm border"><Story /></div>],
} satisfies Meta<typeof PropertiesPanel>
export default meta
type Story = StoryObj<typeof meta>

export const NothingSelected: Story = {}
/** The headline: its text, brand class, colour, sizes. */
export const Text: Story = { render: () => <Stateful src={templateFixture.mjml} selected={[0, 0, 1, 0, 1]} /> }
export const Button: Story = { render: () => <Stateful src={templateFixture.mjml} selected={[0, 0, 1, 0, 3]} /> }
export const Section: Story = { render: () => <Stateful src={templateFixture.mjml} selected={[0, 0, 1]} /> }
/** An include: the block's name and a way to open it. */
export const Include: Story = { render: () => <Stateful src={templateFixture.mjml} selected={[0, 0, 0]} /> }
/** An image with an attribute the catalogue has no control for: it shows under "Other attributes". */
export const OtherAttributes: Story = { render: () => <Stateful src={espTemplateMjmlFixture} selected={[0, 0, 5, 0, 0]} /> }
/** An element the builder does not know: its attributes as text. */
export const Unknown: Story = { render: () => <Stateful src={espTemplateMjmlFixture} selected={[0, 0, 5, 1, 0]} /> }
/** An ESP conditional: read-only, edited in code. */
export const Raw: Story = { render: () => <Stateful src={espTemplateMjmlFixture} selected={[0, 0, 2]} /> }
