import type { Meta, StoryObj } from '@storybook/react-vite'
import { ProjectList } from './project-list'
import { projectSummariesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Projects/ProjectList',
  component: ProjectList,
  tags: ['autodocs'],
  args: { agency: 'northwind-studio', projects: projectSummariesFixture.slice(0, 2) },
} satisfies Meta<typeof ProjectList>
export default meta
type Story = StoryObj<typeof meta>

/** One client's projects. */
export const Default: Story = {}
/** The agency-wide list: a heading per client. */
export const GroupedByClient: Story = { args: { projects: projectSummariesFixture, groupByWorkspace: true } }
