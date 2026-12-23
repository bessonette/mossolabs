import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { PopupTable } from './popup-table'
import { popupsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/PopupTable',
  component: PopupTable,
  tags: ['autodocs'],
  args: { agency: 'northwind-studio', workspace: 'aurora-coffee', popups: popupsFixture, onDelete: fn() },
} satisfies Meta<typeof PopupTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
