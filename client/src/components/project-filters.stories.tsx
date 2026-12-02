import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ProjectFilters } from './project-filters'
import type { ProjectStatus } from '@/lib/constants'

const meta = {
  title: 'Projects/ProjectFilters',
  component: ProjectFilters,
  tags: ['autodocs'],
  args: { q: '', status: undefined, onQChange: fn(), onStatusChange: fn() },
} satisfies Meta<typeof ProjectFilters>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}
export const Filtered: Story = { args: { q: 'report', status: 'draft' } }
/** Wired to local state, as the route wires it to the URL. */
export const Interactive: Story = {
  render: function Render() {
    const [q, setQ] = useState('')
    const [status, setStatus] = useState<ProjectStatus | undefined>()
    return <ProjectFilters q={q} status={status} onQChange={setQ} onStatusChange={setStatus} />
  },
}
