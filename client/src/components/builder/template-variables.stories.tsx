import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TemplateVariables, type TemplateVariablesProps } from './template-variables'
import { Toaster } from '@/components/ui/sonner'
import { brandStyleFixture } from '@/lib/fixtures'
import { resolveSettings, toVariables, variableUses, type EmailVariable } from '@/lib/mjml'

const blocks = [
  { slug: 'cta', mjml: '<mj-button href="var(--cta-url)">var(--cta-label, Shop now)</mj-button>' },
  { slug: 'footer', mjml: '<mj-text><a href="var(--unsubscribe-url)">Unsubscribe</a></mj-text>' },
]
const mjml = '<mjml><mj-body><mj-text><a href="var(--cta-url)">Read on</a></mj-text><mj-include path="cta" /><mj-include path="footer" /></mj-body></mjml>'
const styleVariables = toVariables(resolveSettings(brandStyleFixture.settings))

function Stateful(props: Omit<TemplateVariablesProps, 'onChange'>) {
  const [variables, setVariables] = useState<readonly EmailVariable[]>(props.variables)
  return <TemplateVariables {...props} variables={variables} onChange={setVariables} />
}

const meta = {
  title: 'Builder/TemplateVariables',
  component: TemplateVariables,
  tags: ['autodocs'],
  args: {
    variables: [{ name: 'cta-url', value: 'https://aurora-coffee.example/winter-roast?utm_source=email' }],
    onChange: fn(),
    uses: variableUses(mjml, blocks),
    styleVariables,
  },
  decorators: [(Story) => <div className="max-w-3xl border p-3"><Story /><Toaster /></div>],
  render: (args) => <Stateful {...args} />,
} satisfies Meta<typeof TemplateVariables>
export default meta
type Story = StoryObj<typeof meta>

/** One link set for the email and its CTA block; the footer block still needs its own. */
export const Default: Story = {}
/** Nothing set: everything the email and its blocks ask for is offered. */
export const NothingSet: Story = { args: { variables: [] } }
/** An email that uses no variables. */
export const Empty: Story = { args: { variables: [], uses: [] } }
/** All set; one overrides the brand's colour for this email, one is not used. */
export const AllSet: Story = {
  args: {
    variables: [
      { name: 'cta-url', value: 'https://aurora-coffee.example/winter-roast' },
      { name: 'unsubscribe-url', value: '{{ unsubscribe_url }}' },
      { name: 'color-primary', value: '#B3261E' },
      { name: 'spare', value: 'x' },
    ],
  },
}
/** Names and values are checked as they are typed. */
export const Invalid: Story = {
  args: {
    variables: [
      { name: 'cta-url', value: 'https://aurora-coffee.example/"><b>' },
      { name: 'cta-url', value: 'again' },
      { name: '9lives', value: 'x' },
    ],
  },
}
