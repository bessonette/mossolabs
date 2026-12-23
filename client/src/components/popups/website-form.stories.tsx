import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { WebsiteForm } from './website-form'
import { validationError, workspacesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/WebsiteForm',
  component: WebsiteForm,
  args: {
    embedKey: workspacesFixture[0].embed_key,
    embedUrl: 'https://api.mossolabs.example/e',
    domains: workspacesFixture[0].embed_domains,
    onSubmit: fn(),
  },
} satisfies Meta<typeof WebsiteForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const NoDomains: Story = { args: { domains: [] } }
export const Saving: Story = { args: { isPending: true } }
export const BadDomain: Story = { args: { error: validationError({ 'embed_domains.0': 'The embed_domains.0 field format is invalid.' }) } }
