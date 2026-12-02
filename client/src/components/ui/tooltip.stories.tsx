import type { Meta, StoryObj } from '@storybook/react-vite'
import { Info } from 'lucide-react'
import { Button } from './button'
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip'

const meta = {
  title: 'UI/Tooltip',
  component: Tooltip,
  tags: ['autodocs'],
} satisfies Meta<typeof Tooltip>
export default meta
type Story = StoryObj<typeof meta>

const render: Story['render'] = (args) => (
  <div className="p-10">
    <Tooltip {...args}>
      <TooltipTrigger asChild>
        <Button variant="outline" size="icon" aria-label="About drafts">
          <Info />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Drafts are visible only to you and admins.</TooltipContent>
    </Tooltip>
  </div>
)

export const Default: Story = { render }
export const Open: Story = { render, args: { defaultOpen: true } }
