import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { NewBlockDialog } from './new-block-dialog'
import { serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Builder/NewBlockDialog',
  component: NewBlockDialog,
  tags: ['autodocs'],
  args: { open: true, onOpenChange: fn(), onSubmit: fn() },
} satisfies Meta<typeof NewBlockDialog>
export default meta
type Story = StoryObj<typeof meta>

/** Type a name: the slug follows it until you edit the slug. */
export const Default: Story = {}
export const Pending: Story = { args: { isPending: true } }
export const SlugTaken: Story = { args: { error: validationError({ slug: 'The slug has already been taken.' }) } }
export const ServerError: Story = { args: { error: serverError } }
