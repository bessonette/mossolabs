import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { SubmissionsTable } from './submissions-table'
import { declinedSubmissionFixture, submissionsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/SubmissionsTable',
  component: SubmissionsTable,
  tags: ['autodocs'],
  args: { submissions: [declinedSubmissionFixture, ...submissionsFixture], onDelete: fn(), now: new Date('2026-12-22T12:00:00Z') },
} satisfies Meta<typeof SubmissionsTable>
export default meta
type Story = StoryObj<typeof meta>

/** As a manager sees it: with delete buttons. */
export const Default: Story = {}
/** A member: they see the sign-ups but do not delete them. */
export const ForAMember: Story = { args: { onDelete: undefined } }
/** One pop-up's sign-ups: no pop-up column. */
export const OnePopup: Story = { args: { hidePopup: true } }
