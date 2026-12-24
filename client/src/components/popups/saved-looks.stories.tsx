import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { SavedLooks } from './saved-looks'
import { looksFixture, goalLooksFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/SavedLooks',
  component: SavedLooks,
  args: { looks: looksFixture, onDelete: fn() },
} satisfies Meta<typeof SavedLooks>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** Read-only (a lapsed agency): no delete. */
export const ReadOnly: Story = { args: { onDelete: undefined } }

/** A client's goal looks: bar, track and text colours. */
export const Goals: Story = { render: () => <SavedLooks kind="goal" looks={goalLooksFixture} onDelete={fn()} /> }
