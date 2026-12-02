import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ConfirmDialog } from './confirm-dialog'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Overlays/ConfirmDialog',
  component: ConfirmDialog,
  tags: ['autodocs'],
  args: {
    open: true,
    onOpenChange: fn(),
    onConfirm: fn(),
    title: 'Delete this workspace?',
    description: "“Website relaunch” and its activity will be removed. This can't be undone.",
    confirmLabel: 'Delete workspace',
    variant: 'destructive',
  },
} satisfies Meta<typeof ConfirmDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Destructive: Story = {}
export const Default: Story = {
  args: { title: 'Make Member User staff?', description: 'Staff can see every user and create invites.', confirmLabel: 'Make staff', variant: 'default' },
}
export const Pending: Story = { args: { isPending: true } }
export const WithServerError: Story = {
  args: {
    title: 'Remove your own staff access?',
    confirmLabel: 'Remove staff',
    error: validationError({ is_staff: "You can't remove your own staff access." }),
  },
}
