import type { Meta, StoryObj } from '@storybook/react-vite'
import { Label } from './label'
import { NativeSelect } from './native-select'
import { AGENCY_ROLES, AGENCY_ROLE_LABELS, toOptions } from '@/lib/constants'

const meta = {
  title: 'UI/NativeSelect',
  component: NativeSelect,
  tags: ['autodocs'],
  args: { options: toOptions(AGENCY_ROLES, AGENCY_ROLE_LABELS), 'aria-label': 'Role' },
  decorators: [(Story) => <div className="w-64"><Story /></div>],
} satisfies Meta<typeof NativeSelect>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithPlaceholder: Story = { args: { placeholder: 'All roles', defaultValue: '' } }
export const Small: Story = { args: { size: 'sm' } }
export const Invalid: Story = { args: { 'aria-invalid': true } }
export const Disabled: Story = { args: { disabled: true } }
export const Labelled: Story = {
  render: (args) => (
    <div className="space-y-2">
      <Label htmlFor="role">Role</Label>
      <NativeSelect id="role" {...args} aria-label={undefined} />
    </div>
  ),
}
