import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { fn } from 'storybook/test'
import { FontField } from './font-field'
import { fontsFixture } from '@/lib/fixtures'
import { clientFontStack } from '@/lib/popups/fonts'

const meta = {
  title: 'Popups/FontField',
  component: FontField,
  args: { label: 'Font', value: '', onChange: fn(), uploads: fontsFixture },
  render: function Render(args) {
    const [value, setValue] = useState(args.value)
    return (
      <div className="max-w-xs">
        <FontField
          {...args}
          value={value}
          onChange={(v) => {
            setValue(v)
            args.onChange(v)
          }}
        />
      </div>
    )
  },
} satisfies Meta<typeof FontField>
export default meta
type Story = StoryObj<typeof meta>

/** The site's own font. */
export const Default: Story = {}
/** A bundled font, loaded on the site by the embed script. */
export const Bundled: Story = { args: { value: "'Mosso Anton', Anton, sans-serif" } }
/** One of the client's uploads. */
export const ClientFont: Story = { args: { value: clientFontStack(fontsFixture[0]) } }
/** A font the site loads itself, by name. */
export const SiteFont: Story = { args: { value: "'Brandon Grotesque', sans-serif" } }
export const NoUploads: Story = { args: { uploads: [] } }
export const Invalid: Story = { args: { value: 'Brandon; color: red' } }
