import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ApiTokensTable } from './api-tokens-table'
import { apiTokensFixture, FIXED_NOW } from '@/lib/fixtures'

const meta = {
  title: 'Settings/ApiTokensTable',
  component: ApiTokensTable,
  tags: ['autodocs'],
  args: { tokens: apiTokensFixture, onRevoke: fn(), now: new Date(FIXED_NOW) },
} satisfies Meta<typeof ApiTokensTable>
export default meta
type Story = StoryObj<typeof meta>

/** One used today, one never used, one expired. */
export const Default: Story = {}
/** A token whose agency is gone. */
export const AgencyRemoved: Story = { args: { tokens: [{ ...apiTokensFixture[1], agency: null }] } }
