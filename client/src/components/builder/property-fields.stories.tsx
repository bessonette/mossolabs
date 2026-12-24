import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BlockField, ChoiceField, ColorField, ContentField, ImageField, LengthField, TextField } from './property-fields'
import { colorVariables, lengthVariables } from '@/lib/builder'
import { assetsFixture, blocksFixture, brandStyleFixture, countdownsFixture } from '@/lib/fixtures'
import { resolveSettings, toVariables } from '@/lib/mjml'

const vars = toVariables(resolveSettings(brandStyleFixture.settings))

/** A field with its own value, so it can be typed in. */
function Live<P extends { value: string; onChange: (v: string) => void }>({ Field, props }: { Field: React.ComponentType<P>; props: Omit<P, 'value' | 'onChange'> & { value?: string } }) {
  const [value, setValue] = useState(props.value ?? '')
  return <Field {...(props as unknown as P)} value={value} onChange={setValue} />
}

const meta = {
  title: 'Builder/PropertyFields',
  component: TextField,
  tags: ['autodocs'],
  args: { label: 'Alt text', value: 'Roasted beans', onChange: fn() },
  decorators: [(Story) => <div className="max-w-xs"><Story /></div>],
} satisfies Meta<typeof TextField>
export default meta
type Story = StoryObj<typeof meta>

export const Text: Story = {}
export const Url: Story = { render: () => <Live Field={TextField} props={{ label: 'Link', value: 'https://example.com', type: 'url', mono: true }} /> }
export const Content: Story = {
  render: () => <Live Field={ContentField} props={{ label: 'Text (HTML allowed)', multiline: true, value: 'Thanks for subscribing. <b>Your first bag</b> ships Monday.' }} />,
}
/** Brand colours first (they write `var(--color-primary)`), then any value. */
export const Color: Story = { render: () => <Live Field={ColorField} props={{ label: 'Colour', colors: colorVariables(vars), value: 'var(--color-primary)' }} /> }
export const ColorCustomValue: Story = { render: () => <Live Field={ColorField} props={{ label: 'Background', colors: colorVariables(vars), value: '#334455' }} /> }
export const Size: Story = {
  render: () => <Live Field={LengthField} props={{ label: 'Size', placeholder: '16px', options: lengthVariables(vars, { name: 'font-size', type: 'size' }), value: 'var(--size-h2)' }} />,
}
export const Spacing: Story = {
  render: () => <Live Field={LengthField} props={{ label: 'Padding', placeholder: '10px 25px', options: lengthVariables(vars, { name: 'padding', type: 'spacing' }), value: '' }} />,
}
export const Choice: Story = {
  render: () => <Live Field={ChoiceField} props={{ label: 'Align', options: ['left', 'center', 'right'], labels: { left: 'Left', center: 'Centre', right: 'Right' }, value: 'center' }} />,
}
export const BrandClass: Story = { render: () => <Live Field={ChoiceField} props={{ label: 'Brand class', options: ['h1', 'h2', 'h3', 'muted', 'surface', 'primary'], value: 'h1' }} /> }
export const Image: Story = { render: () => <Live Field={ImageField} props={{ label: 'Image', assets: assetsFixture, value: 'asset:hero.jpg' }} /> }
/** A countdown to a deadline as the source: the API draws it at each open. */
export const ImageCountdown: Story = {
  render: () => <Live Field={ImageField} props={{ label: 'Image', assets: assetsFixture, countdowns: countdownsFixture, value: 'countdown:winter-sale-ends' }} />,
}
export const ImageUrl: Story = { render: () => <Live Field={ImageField} props={{ label: 'Image', assets: assetsFixture, value: 'https://example.com/a.png' }} /> }
export const Block: Story = { render: () => <Live Field={BlockField} props={{ label: 'Block', blocks: blocksFixture, value: 'footer' }} /> }
