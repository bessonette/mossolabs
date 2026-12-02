import type { Meta, StoryObj } from '@storybook/react-vite'
import { Plus } from 'lucide-react'
import { PageHeader } from './page-header'
import { StatusBadge } from './status-badge'
import { Button } from './ui/button'

const meta = {
  title: 'Layout/PageHeader',
  component: PageHeader,
  tags: ['autodocs'],
  args: {
    title: 'Projects',
    description: 'Everything you own, newest first.',
  },
} satisfies Meta<typeof PageHeader>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithActions: Story = {
  args: {
    actions: (
      <Button>
        <Plus /> New project
      </Button>
    ),
  },
}
export const WithEyebrowAndMeta: Story = {
  name: 'Eyebrow and meta (detail page)',
  args: {
    title: 'Website relaunch',
    description: 'Owned by Ada Admin · updated 3 days ago',
    eyebrow: <a href="#" className="hover:text-foreground">← Projects</a>,
    meta: <StatusBadge kind="project" value="active" />,
    actions: <Button variant="outline">Edit</Button>,
  },
}
export const SmallCentered: Story = {
  name: 'Small, centred (auth cards)',
  args: { size: 'sm', align: 'center', title: 'Log in', description: 'Welcome back.' },
}
