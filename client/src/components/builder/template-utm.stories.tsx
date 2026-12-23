import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TemplateUtm, type TemplateUtmProps } from './template-utm'
import type { Utm } from '@/lib/mjml'

function Stateful(props: Omit<TemplateUtmProps, 'onChange'>) {
  const [utm, setUtm] = useState<Utm>(props.utm)
  return <TemplateUtm {...props} utm={utm} onChange={setUtm} />
}

const meta = {
  title: 'Builder/TemplateUtm',
  component: TemplateUtm,
  tags: ['autodocs'],
  args: { utm: { source: 'newsletter', medium: 'email', campaign: 'winter-roast' }, onChange: fn() },
  decorators: [(Story) => <div className="max-w-3xl border p-3"><Story /></div>],
  render: (args) => <Stateful {...args} />,
} satisfies Meta<typeof TemplateUtm>
export default meta
type Story = StoryObj<typeof meta>

/** Three parameters set: the line shows what is added to a link. */
export const Default: Story = {}
/** Nothing set: links are left as written. */
export const Empty: Story = { args: { utm: {} } }
/** An ESP tag as a value stays readable in the address. */
export const WithEspTag: Story = { args: { utm: { source: 'newsletter', campaign: '{{ campaign.name }}' } } }
export const WithError: Story = { args: { error: (key) => (key === 'source' ? 'The source field must not be greater than 120 characters.' : undefined) } }
