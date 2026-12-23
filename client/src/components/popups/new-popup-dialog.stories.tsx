import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { NewPopupDialog } from './new-popup-dialog'
import { serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Popups/NewPopupDialog',
  component: NewPopupDialog,
  args: { open: true, onOpenChange: fn(), onSubmit: fn() },
} satisfies Meta<typeof NewPopupDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Creating: Story = { args: { isPending: true } }
export const NameMissing: Story = { args: { error: validationError({ name: 'The name field is required.' }) } }
export const ServerError: Story = { args: { error: serverError } }
