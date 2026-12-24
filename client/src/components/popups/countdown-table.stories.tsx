import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CountdownTable } from './countdown-table'
import { countdownsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/CountdownTable',
  component: CountdownTable,
  tags: ['autodocs'],
  // A fixed "now", so the Black Friday one has ended and the winter sale has not.
  args: { countdowns: countdownsFixture, onEdit: fn(), onEmail: fn(), onDelete: fn(), now: Date.UTC(2026, 11, 23) },
} satisfies Meta<typeof CountdownTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
