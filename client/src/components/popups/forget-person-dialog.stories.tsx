import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ForgetPersonDialog } from './forget-person-dialog'

const meta = {
  title: 'Popups/ForgetPersonDialog',
  component: ForgetPersonDialog,
  args: { open: true, onOpenChange: fn(), onSubmit: fn(), client: 'Aurora Coffee' },
} satisfies Meta<typeof ForgetPersonDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Deleting: Story = { args: { isPending: true } }
