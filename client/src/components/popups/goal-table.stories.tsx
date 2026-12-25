import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GoalTable } from './goal-table'
import { goalsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/GoalTable',
  component: GoalTable,
  tags: ['autodocs'],
  args: { goals: goalsFixture, onEdit: fn(), onEmail: fn(), onLinks: fn(), onDelete: fn() },
} satisfies Meta<typeof GoalTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** Past the target: the bar stops full. */
export const PastTheTarget: Story = { args: { goals: [{ ...goalsFixture[0], current: 6200 }] } }
