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
    title: 'Clients',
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
        <Plus /> New client
      </Button>
    ),
  },
}
export const WithEyebrowAndMeta: Story = {
  name: 'Eyebrow and meta (detail page)',
  args: {
    title: 'Aurora Coffee',
    description: 'Client · created 3 days ago',
    eyebrow: <a href="#" className="hover:text-foreground">← Clients</a>,
    meta: <StatusBadge kind="role" value="admin" />,
    actions: <Button variant="outline">Rename</Button>,
  },
}
export const SmallCentered: Story = {
  name: 'Small, centred (auth cards)',
  args: { size: 'sm', align: 'center', title: 'Log in', description: 'Welcome back.' },
}
