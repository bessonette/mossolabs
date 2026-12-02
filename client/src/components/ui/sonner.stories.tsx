import type { Meta, StoryObj } from '@storybook/react-vite'
import { toast } from 'sonner'
import { Button } from './button'
import { Toaster } from './sonner'

/** One `<Toaster />` lives in routes/__root.tsx; anywhere else just calls `toast(...)` from 'sonner'. */
const meta = {
  title: 'UI/Toaster (sonner)',
  component: Toaster,
  tags: ['autodocs'],
} satisfies Meta<typeof Toaster>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      <Toaster {...args} />
      <Button variant="outline" onClick={() => toast('Project created')}>Default</Button>
      <Button variant="outline" onClick={() => toast.success('Saved', { description: 'Your changes are live.' })}>Success</Button>
      <Button variant="outline" onClick={() => toast.error('Could not save the project')}>Error</Button>
    </div>
  ),
}
