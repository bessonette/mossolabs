import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ApiTokenCreated } from './api-token-created'
import { createdApiTokenFixture, mcpUrlFixture } from '@/lib/fixtures'

const meta = {
  title: 'Settings/ApiTokenCreated',
  component: ApiTokenCreated,
  tags: ['autodocs'],
  args: {
    name: createdApiTokenFixture.name,
    agencyName: createdApiTokenFixture.agency?.name,
    secret: createdApiTokenFixture.token!,
    mcpUrl: mcpUrlFixture,
    onDone: fn(),
  },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof ApiTokenCreated>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
