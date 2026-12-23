import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GoalDialog } from './goal-dialog'
import { goalsFixture, serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Popups/GoalDialog',
  component: GoalDialog,
  args: { open: true, onOpenChange: fn(), onSubmit: fn() },
} satisfies Meta<typeof GoalDialog>
export default meta
type Story = StoryObj<typeof meta>

export const New: Story = {}
export const EditMoney: Story = { args: { goal: goalsFixture[0] } }
export const EditNumber: Story = { args: { goal: goalsFixture[1] } }
export const Saving: Story = { args: { goal: goalsFixture[0], isPending: true } }
export const CurrencyMissing: Story = { args: { error: validationError({ currency: 'The currency field is required when format is currency.' }) } }
export const ServerError: Story = { args: { error: serverError } }
