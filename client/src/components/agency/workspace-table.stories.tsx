import type { Meta, StoryObj } from '@storybook/react-vite'
import { WorkspaceTable } from './workspace-table'
import { workspacesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Agency/WorkspaceTable',
  component: WorkspaceTable,
  tags: ['autodocs'],
  args: { agency: 'northwind-studio', workspaces: workspacesFixture },
} satisfies Meta<typeof WorkspaceTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const OneRow: Story = { args: { workspaces: workspacesFixture.slice(0, 1) } }
