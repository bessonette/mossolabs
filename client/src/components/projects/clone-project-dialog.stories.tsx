import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CloneProjectDialog } from './clone-project-dialog'
import { projectFixture, serverError } from '@/lib/fixtures'

const meta = {
  title: 'Projects/CloneProjectDialog',
  component: CloneProjectDialog,
  tags: ['autodocs'],
  args: { open: true, onOpenChange: fn(), onSubmit: fn(), project: projectFixture },
} satisfies Meta<typeof CloneProjectDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const NoDueDate: Story = { args: { project: { ...projectFixture, due_on: null } } }
export const Pending: Story = { args: { isPending: true } }
export const Failed: Story = { args: { error: serverError } }
