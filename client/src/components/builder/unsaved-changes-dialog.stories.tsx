import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { UnsavedChangesDialog } from './unsaved-changes-dialog'

const meta = {
  title: 'Builder/UnsavedChangesDialog',
  component: UnsavedChangesDialog,
  tags: ['autodocs'],
  args: { open: true, onStay: fn(), onLeave: fn() },
} satisfies Meta<typeof UnsavedChangesDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
