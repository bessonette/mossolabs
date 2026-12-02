import type { Meta, StoryObj } from '@storybook/react-vite'
import { Label } from './label'
import { NativeSelect } from './native-select'
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS, toOptions } from '@/lib/constants'

const meta = {
  title: 'UI/NativeSelect',
  component: NativeSelect,
  tags: ['autodocs'],
  args: { options: toOptions(PROJECT_STATUSES, PROJECT_STATUS_LABELS), 'aria-label': 'Status' },
  decorators: [(Story) => <div className="w-64"><Story /></div>],
} satisfies Meta<typeof NativeSelect>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithPlaceholder: Story = { args: { placeholder: 'All statuses', defaultValue: '' } }
export const Small: Story = { args: { size: 'sm' } }
export const Invalid: Story = { args: { 'aria-invalid': true } }
export const Disabled: Story = { args: { disabled: true } }
export const Labelled: Story = {
  render: (args) => (
    <div className="space-y-2">
      <Label htmlFor="status">Status</Label>
      <NativeSelect id="status" {...args} aria-label={undefined} />
    </div>
  ),
}
