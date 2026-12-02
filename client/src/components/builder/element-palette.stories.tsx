import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ElementPalette } from './element-palette'
import { assetsFixture, blocksFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/ElementPalette',
  component: ElementPalette,
  tags: ['autodocs'],
  args: { blocks: blocksFixture, assets: assetsFixture, onAdd: fn(), onDragStart: fn(), onDragEnd: fn(), agency: 'northwind-studio', workspace: 'aurora-coffee' },
  decorators: [(Story) => <div className="max-w-sm border"><Story /></div>],
} satisfies Meta<typeof ElementPalette>
export default meta
type Story = StoryObj<typeof meta>

/** Standard elements, the workspace's blocks and its images. Click to add, or drag onto the outline. */
export const Default: Story = {}
/** A new workspace: no blocks or images yet. */
export const Empty: Story = { args: { blocks: [], assets: [] } }
/** A template without an mj-body: nothing can be added. */
export const Disabled: Story = { args: { disabled: true } }
