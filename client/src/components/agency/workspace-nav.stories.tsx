import type { Meta, StoryObj } from '@storybook/react-vite'
import { WorkspaceNav } from './workspace-nav'

const meta = {
  title: 'Agency/WorkspaceNav',
  component: WorkspaceNav,
  tags: ['autodocs'],
  args: { agency: 'northwind-studio', workspace: 'aurora-coffee', manager: true },
} satisfies Meta<typeof WorkspaceNav>
export default meta
type Story = StoryObj<typeof meta>

/** On the workspace's index: Templates is active. */
export const Templates: Story = { parameters: { router: { initialEntries: ['/a/northwind-studio/w/aurora-coffee'] } } }
export const Images: Story = { parameters: { router: { initialEntries: ['/a/northwind-studio/w/aurora-coffee/images'] } } }
export const Styles: Story = { parameters: { router: { initialEntries: ['/a/northwind-studio/w/aurora-coffee/styles'] } } }
/** A member: no Settings. */
export const Member: Story = { args: { manager: false } }
