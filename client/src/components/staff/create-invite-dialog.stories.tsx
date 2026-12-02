import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CreateInviteDialog } from './create-invite-dialog'
import { invitesFixture, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Staff/CreateInviteDialog',
  component: CreateInviteDialog,
  tags: ['autodocs'],
  args: { open: true, onOpenChange: fn(), onSubmit: fn() },
} satisfies Meta<typeof CreateInviteDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Form: Story = {}
export const Pending: Story = { args: { isPending: true } }
export const EmailTaken: Story = { args: { error: validationError({ email: 'That email already has an account.' }) } }
export const Created: Story = { args: { created: invitesFixture[0] } }
