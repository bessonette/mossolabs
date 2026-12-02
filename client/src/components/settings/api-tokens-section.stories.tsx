import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ApiTokensSection } from './api-tokens-section'
import { agenciesFixture, apiTokensFixture, createdApiTokenFixture, FIXED_NOW, mcpUrlFixture, serverError } from '@/lib/fixtures'

const meta = {
  title: 'Settings/ApiTokensSection',
  component: ApiTokensSection,
  tags: ['autodocs'],
  args: {
    mcpUrl: mcpUrlFixture,
    agencies: agenciesFixture,
    tokens: apiTokensFixture,
    onCreate: fn(),
    onDone: fn(),
    onRevoke: fn(),
    now: new Date(FIXED_NOW),
  },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof ApiTokensSection>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** Right after creating: the secret and the setup, once. */
export const JustCreated: Story = { args: { created: createdApiTokenFixture } }
export const NoTokens: Story = { args: { tokens: [] } }
/** A token needs an agency: no form. */
export const NoAgency: Story = { args: { agencies: [], tokens: [] } }
export const Loading: Story = { args: { tokens: undefined } }
export const LoadError: Story = { args: { loadError: serverError } }
