import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { StyleSettingsForm } from './style-settings-form'
import { brandStyleFixture, overlayStyleFixture, validationError } from '@/lib/fixtures'
import { resolveSettings } from '@/lib/mjml'

const meta = {
  title: 'Builder/StyleSettingsForm',
  component: StyleSettingsForm,
  tags: ['autodocs'],
  args: { value: brandStyleFixture.settings, onChange: fn(), inherited: resolveSettings() },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof StyleSettingsForm>
export default meta
type Story = StoryObj<typeof meta>

/** The brand style: placeholders are the builder's defaults. */
export const Brand: Story = {}
/** An overlay: placeholders are the brand's values; empty fields inherit them. */
export const Overlay: Story = {
  args: { value: overlayStyleFixture.settings, inherited: resolveSettings(brandStyleFixture.settings), overlay: true },
}
export const WithWebFont: Story = {
  args: {
    value: { ...brandStyleFixture.settings, fonts: { body: "'Inter', Arial, sans-serif", web: [{ name: 'Inter', url: 'https://fonts.googleapis.com/css2?family=Inter' }] } },
  },
}
export const ServerErrors: Story = {
  args: {
    value: { colors: { primary: '#7B3F1' }, custom: [{ name: 'Accent', value: '#C8873A' }] },
    error: validationError({
      'settings.colors.primary': 'The settings.colors.primary field format is invalid.',
      'settings.custom.0.name': 'The settings.custom.0.name field format is invalid.',
    }),
  },
}
/** Live: edit and watch the value. */
export const Interactive: Story = {
  render: (args) => {
    const [value, setValue] = useState(args.value)
    return (
      <div className="grid gap-6">
        <StyleSettingsForm {...args} value={value} onChange={setValue} />
        <pre className="border p-3 font-mono text-xs">{JSON.stringify(value, null, 2)}</pre>
      </div>
    )
  },
}
