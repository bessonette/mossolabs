import type { Meta, StoryObj } from '@storybook/react-vite'
import { Plus } from 'lucide-react'
import { SectionHeader } from './section-header'
import { Button } from './ui/button'

const meta = {
  title: 'Layout/SectionHeader',
  component: SectionHeader,
  tags: ['autodocs'],
  args: { title: 'Templates', description: '2 emails' },
} satisfies Meta<typeof SectionHeader>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithAction: Story = {
  args: {
    actions: (
      <Button variant="brand">
        <Plus />
        New template
      </Button>
    ),
  },
}
