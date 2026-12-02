import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BlockDetails } from './block-details'
import { Toaster } from '@/components/ui/sonner'

const meta = {
  title: 'Builder/BlockDetails',
  component: BlockDetails,
  tags: ['autodocs'],
  args: {
    slug: 'wordmark',
    description: 'The name, set in the heading font. Used by the header.',
    onDescriptionChange: fn(),
    usedBy: [{ id: 2, name: 'Header' }],
  },
  decorators: [(Story) => <><Story /><Toaster /></>],
} satisfies Meta<typeof BlockDetails>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const NotIncluded: Story = { args: { slug: 'footer', description: '', usedBy: [] } }
