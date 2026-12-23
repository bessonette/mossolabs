import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { IssuesPanel } from './issues-panel'

const meta = {
  title: 'Builder/IssuesPanel',
  component: IssuesPanel,
  tags: ['autodocs'],
  args: {
    onSelect: fn(),
    issues: [
      { source: 'assemble', line: 3, message: 'Block "hero" does not exist for this client.' },
      { source: 'mjml', line: 7, tagName: 'mj-text', message: 'Attribute colour is illegal' },
      { source: 'assemble', message: "var(--brand-accent) is not set by the email's variables, the brand style or the overlay." },
    ],
  },
  decorators: [(Story) => <div className="max-w-xl border-x border-b"><Story /></div>],
} satisfies Meta<typeof IssuesPanel>
export default meta
type Story = StoryObj<typeof meta>

export const WithIssues: Story = {}
/** Quiet when there is nothing to say. */
export const NoIssues: Story = { args: { issues: [] } }
/** Without `onSelect` (the style editor): lines are not links. */
export const ReadOnly: Story = { args: { onSelect: undefined } }
