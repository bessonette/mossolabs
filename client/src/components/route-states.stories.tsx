import type { Meta, StoryObj } from '@storybook/react-vite'
import { NotFound, RouteError } from './route-states'

const meta = {
  title: 'Layout/Route states',
  component: NotFound,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof NotFound>
export default meta
type Story = StoryObj<typeof meta>

export const PageNotFound: Story = {}
export const RenderError: Story = {
  render: () => <RouteError error={new Error('Cannot read properties of undefined (reading "name")')} reset={() => {}} />,
}
