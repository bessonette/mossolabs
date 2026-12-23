import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { AddDeliverableDialog } from './add-deliverable-dialog'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Projects/AddDeliverableDialog',
  component: AddDeliverableDialog,
  tags: ['autodocs'],
  args: { open: true, onOpenChange: fn(), onSubmit: fn() },
} satisfies Meta<typeof AddDeliverableDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Pending: Story = { args: { isPending: true } }
export const ServerError: Story = { args: { error: validationError({ name: 'The name field must not be greater than 160 characters.' }) } }
