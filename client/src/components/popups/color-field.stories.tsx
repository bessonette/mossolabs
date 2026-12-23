import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { fn } from 'storybook/test'
import { ColorField } from './color-field'

const meta = {
  title: 'Popups/ColorField',
  component: ColorField,
  args: { label: 'Background', value: '#c92a18', onChange: fn() },
  render: function Render(args) {
    const [value, setValue] = useState(args.value)
    return (
      <div className="w-64">
        <ColorField {...args} value={value} onChange={(v) => (setValue(v), args.onChange(v))} />
      </div>
    )
  },
} satisfies Meta<typeof ColorField>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Inherit: Story = { args: { value: '' } }
export const Invalid: Story = { args: { value: '#zzz' } }
export const LabelHidden: Story = { args: { labelHidden: true } }
