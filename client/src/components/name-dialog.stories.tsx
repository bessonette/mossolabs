import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { NameDialog } from './name-dialog'
import { serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Overlays/NameDialog',
  component: NameDialog,
  tags: ['autodocs'],
  args: {
    open: true,
    onOpenChange: fn(),
    onSubmit: fn(),
    title: 'New template',
    description: 'It starts from a short example that uses the brand style.',
    label: 'Template name',
    submitLabel: 'Create template',
  },
} satisfies Meta<typeof NameDialog>
export default meta
type Story = StoryObj<typeof meta>

export const NewTemplate: Story = {}
export const NewOverlay: Story = {
  args: { title: 'New overlay', description: 'It starts empty, so it looks like the brand style until you change something.', label: 'Overlay name', submitLabel: 'Create overlay' },
}
export const Pending: Story = { args: { isPending: true } }
export const FieldError: Story = { args: { error: validationError({ name: 'The name field is required.' }) } }
export const ServerError: Story = { args: { error: serverError } }
