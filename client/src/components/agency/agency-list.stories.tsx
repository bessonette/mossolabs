import type { Meta, StoryObj } from '@storybook/react-vite'
import { AgencyList } from './agency-list'
import { agenciesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Agency/AgencyList',
  component: AgencyList,
  tags: ['autodocs'],
  args: { agencies: agenciesFixture },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof AgencyList>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
