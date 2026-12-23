import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { DeliverableCard } from './deliverable-card'
import { deliverablesFixture, peopleFixture, templatesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Projects/DeliverableCard',
  component: DeliverableCard,
  tags: ['autodocs'],
  args: {
    agency: 'northwind-studio',
    workspace: 'aurora-coffee',
    deliverable: deliverablesFixture[0],
    people: peopleFixture,
    templates: templatesFixture,
    onUpdate: fn(),
    onDelete: fn(),
    onToggleTask: fn(),
    onUpdateTask: fn(),
    onDeleteTask: fn(),
    onAddTask: fn(),
  },
} satisfies Meta<typeof DeliverableCard>
export default meta
type Story = StoryObj<typeof meta>

/** Every task done, nobody put it in review: flagged, with "Put in review". */
export const ReadyForReview: Story = {}
/** Signed off with a task still open. */
export const SignedOffWithOpenTasks: Story = { args: { deliverable: deliverablesFixture[1] } }
/** Nothing planned yet (kind "other": no linked email, no checklist). */
export const NoTasks: Story = { args: { deliverable: deliverablesFixture[2] } }
/** In review and past its date: "Approve" shows. */
export const InReviewOverdue: Story = { args: { deliverable: deliverablesFixture[3] } }
/** An email deliverable with no email linked. */
export const NoLinkedEmail: Story = { args: { deliverable: { ...deliverablesFixture[0], template: null } } }
/** Read-only agency. */
export const Disabled: Story = { args: { disabled: true } }
