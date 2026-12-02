import type { Meta, StoryObj } from '@storybook/react-vite'
import { Input } from './input'
import { Label } from './label'

const meta = {
  title: 'UI/Label',
  component: Label,
  tags: ['autodocs'],
  args: { children: 'Email', htmlFor: 'email' },
} satisfies Meta<typeof Label>
export default meta
type Story = StoryObj<typeof meta>

export const WithInput: Story = {
  render: (args) => (
    <div className="w-72 space-y-2">
      <Label {...args} />
      <Input id="email" type="email" />
    </div>
  ),
}
