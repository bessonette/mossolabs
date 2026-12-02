import type { Meta, StoryObj } from '@storybook/react-vite'
import { ProjectTable } from './project-table'
import { projectsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Projects/ProjectTable',
  component: ProjectTable,
  tags: ['autodocs'],
  args: { projects: projectsFixture },
} satisfies Meta<typeof ProjectTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Stale: Story = { name: 'Stale (new filter loading)', args: { stale: true } }
export const OneRow: Story = { args: { projects: projectsFixture.slice(0, 1) } }
