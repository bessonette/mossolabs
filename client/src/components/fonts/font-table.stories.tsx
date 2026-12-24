import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { FontTable } from './font-table'
import { fontsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Fonts/FontTable',
  component: FontTable,
  tags: ['autodocs'],
  args: { fonts: fontsFixture, onDelete: fn() },
} satisfies Meta<typeof FontTable>
export default meta
type Story = StoryObj<typeof meta>

/** As an owner or admin sees it: with delete buttons. */
export const Default: Story = {}
/** As a member sees it: the fonts, nothing to delete. */
export const Member: Story = { args: { onDelete: undefined } }
