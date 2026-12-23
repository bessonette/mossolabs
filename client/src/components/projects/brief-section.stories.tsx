import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BriefSection } from './brief-section'
import { projectFixture } from '@/lib/fixtures'

const meta = {
  title: 'Projects/BriefSection',
  component: BriefSection,
  tags: ['autodocs'],
  args: { brief: projectFixture.brief, onSave: fn() },
} satisfies Meta<typeof BriefSection>
export default meta
type Story = StoryObj<typeof meta>

export const Closed: Story = {}
/** Line breaks and indentation as pasted. */
export const Open: Story = { args: { defaultOpen: true } }
/** Markup in a brief shows as text. */
export const MarkupAsText: Story = { args: { defaultOpen: true, brief: '<b>Not bold</b> <script>alert(1)</script>' } }
export const Empty: Story = { args: { brief: null, defaultOpen: true } }
