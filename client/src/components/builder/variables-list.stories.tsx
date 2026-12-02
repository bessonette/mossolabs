import type { Meta, StoryObj } from '@storybook/react-vite'
import { VariablesList } from './variables-list'
import { Toaster } from '@/components/ui/sonner'
import { brandStyleFixture, overlayStyleFixture } from '@/lib/fixtures'
import { resolveSettings, toVariables } from '@/lib/mjml'

const meta = {
  title: 'Builder/VariablesList',
  component: VariablesList,
  tags: ['autodocs'],
  args: { variables: toVariables(resolveSettings(brandStyleFixture.settings)) },
  decorators: [(Story) => <div className="max-w-lg"><Story /><Toaster /></div>],
} satisfies Meta<typeof VariablesList>
export default meta
type Story = StoryObj<typeof meta>

export const Brand: Story = {}
export const WithOverlay: Story = { args: { variables: toVariables(resolveSettings(brandStyleFixture.settings, overlayStyleFixture.settings)) } }
export const Defaults: Story = { args: { variables: toVariables(resolveSettings()) } }
