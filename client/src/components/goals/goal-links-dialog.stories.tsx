import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GoalLinksDialog } from './goal-links-dialog'
import { goalLinkCreatedFixture, goalLinksFixture, goalsFixture, goalUpdatesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Goals/GoalLinksDialog',
  component: GoalLinksDialog,
  args: {
    open: true,
    onOpenChange: fn(),
    goal: goalsFixture[0],
    links: goalLinksFixture,
    updates: goalUpdatesFixture,
    canManage: true,
    onCreate: fn(),
    onTurnOff: fn(),
    onRestore: fn(),
  },
} satisfies Meta<typeof GoalLinksDialog>
export default meta
type Story = StoryObj<typeof meta>

/** A manager: makes and turns off links, restores changes. */
export const Default: Story = {}
/** Just after making a link: shown this once. */
export const JustMade: Story = { args: { created: goalLinkCreatedFixture, links: [goalLinkCreatedFixture, ...goalLinksFixture] } }
/** A member sees the links and restores changes, but does not make links. */
export const Member: Story = { args: { canManage: false } }
export const Empty: Story = { args: { links: [], updates: [] } }
export const Loading: Story = { args: { isLoading: true } }
