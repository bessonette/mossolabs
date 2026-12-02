import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GrantForm } from './grant-form'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Staff/GrantForm',
  component: GrantForm,
  tags: ['autodocs'],
  args: { onSubmit: fn() },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof GrantForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Pending: Story = { args: { isPending: true } }
export const ServerError: Story = { args: { error: validationError({ ends_at: 'The ends at field must be a date after now.' }) } }
