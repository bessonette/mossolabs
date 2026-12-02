import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { Monitor, Smartphone } from 'lucide-react'
import { Segmented } from './segmented'

const OPTIONS = [
  { value: 'settings', label: 'Settings' },
  { value: 'css', label: 'CSS' },
  { value: 'variables', label: 'Variables' },
] as const

const meta = {
  title: 'Actions/Segmented',
  component: Segmented<'settings' | 'css' | 'variables'>,
  tags: ['autodocs'],
  args: { label: 'Edit', value: 'settings', options: OPTIONS, onChange: fn() },
} satisfies Meta<typeof Segmented<'settings' | 'css' | 'variables'>>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Large: Story = { args: { size: 'default', value: 'css' } }
/** With icons, and live state. */
export const Interactive: Story = {
  render: () => {
    const [value, setValue] = useState<'desktop' | 'mobile'>('desktop')
    return (
      <Segmented
        label="Preview width"
        value={value}
        onChange={setValue}
        options={[
          { value: 'desktop', label: 'Desktop', icon: Monitor },
          { value: 'mobile', label: 'Mobile', icon: Smartphone },
        ]}
      />
    )
  },
}
