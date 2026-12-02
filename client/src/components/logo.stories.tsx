import type { Meta, StoryObj } from '@storybook/react-vite'
import { Logo, LogoSymbol } from './logo'

const meta = {
  title: 'Brand/Logo',
  component: Logo,
  tags: ['autodocs'],
  args: { size: 48 },
} satisfies Meta<typeof Logo>
export default meta
type Story = StoryObj<typeof meta>

export const Lockup: Story = {}
export const Wordmark: Story = { args: { variant: 'wordmark' } }
export const MinimumSize: Story = { name: 'Lockup, minimum size (24px)', args: { size: 24 } }
export const Symbol: Story = {
  name: 'Symbol sizes (marks drop below 32px)',
  render: () => (
    <div className="flex items-end gap-6">
      {[96, 48, 32, 24, 16].map((size) => (
        <LogoSymbol key={size} size={size} aria-label={`Mosso Labs symbol, ${size}px`} />
      ))}
    </div>
  ),
}
