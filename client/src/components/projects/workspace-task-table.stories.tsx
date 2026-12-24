import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { WorkspaceTaskTable } from './workspace-task-table'
import { doneWorkspaceTasksFixture, workspaceTasksFixture } from '@/lib/fixtures'

const meta = {
  title: 'Projects/WorkspaceTaskTable',
  component: WorkspaceTaskTable,
  args: { agency: 'northwind-studio', workspace: 'aurora-coffee', tasks: workspaceTasksFixture, onToggle: fn() },
} satisfies Meta<typeof WorkspaceTaskTable>
export default meta
type Story = StoryObj<typeof meta>

export const Open: Story = {}
export const Done: Story = { args: { tasks: doneWorkspaceTasksFixture } }
export const ReadOnly: Story = { args: { disabled: true } }
