import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ElementPalette } from './element-palette'
import { assetsFixture, blocksFixture, countdownsFixture, goalsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/ElementPalette',
  component: ElementPalette,
  tags: ['autodocs'],
  args: { blocks: blocksFixture, assets: assetsFixture, countdowns: countdownsFixture, goals: goalsFixture, now: Date.UTC(2026, 11, 23), onAdd: fn(), onDragStart: fn(), onDragEnd: fn(), agency: 'northwind-studio', workspace: 'aurora-coffee' },
  decorators: [(Story) => <div className="max-w-sm border"><Story /></div>],
} satisfies Meta<typeof ElementPalette>
export default meta
type Story = StoryObj<typeof meta>

/**
 * Standard elements, the client's blocks, its images, its countdowns to a deadline (the
 * evergreen one is left out: an email cannot show it) and its goals. Click to add, or drag onto the outline.
 */
export const Default: Story = {}
/** A new client: no blocks, images or countdowns yet. */
export const Empty: Story = { args: { blocks: [], assets: [], countdowns: [], goals: [] } }
/** An email without an mj-body: nothing can be added. */
export const Disabled: Story = { args: { disabled: true } }
