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
/** A bundled font, downloaded by each visitor from our server: the line says how much. */
export const Bundled: Story = { args: { value: "'Mosso Anton', Anton, sans-serif" } }
/** One of the client's uploads, as its WOFF2 copy. */
export const ClientFont: Story = { args: { value: clientFontStack(fontsFixture[0]) } }
/** An upload whose WOFF2 copy is still being made: sites get the original meanwhile. */
export const ClientFontPending: Story = { args: { value: clientFontStack(fontsFixture[1]) } }
/** A font the site loads itself, by name: nothing to download. */
export const SiteFont: Story = { args: { value: "'Brandon Grotesque', sans-serif" } }
/** One of ours with another fallback after it: still shown as itself. */
export const OtherFallback: Story = { args: { value: `'${fontsFixture[0].family}', 'Aurora Display', serif` } }
export const NoUploads: Story = { args: { uploads: [] } }
export const Invalid: Story = { args: { value: 'Brandon; color: red' } }
