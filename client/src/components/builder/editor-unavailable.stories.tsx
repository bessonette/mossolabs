import type { Meta, StoryObj } from '@storybook/react-vite'
import { EditorUnavailable } from './editor-unavailable'
import { ApiError } from '@/lib/api'
import { serverError } from '@/lib/fixtures'

const meta = {
  title: 'Builder/EditorUnavailable',
  component: EditorUnavailable,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { what: 'Template', back: <a href="#templates">← Templates</a> },
} satisfies Meta<typeof EditorUnavailable>
export default meta
type Story = StoryObj<typeof meta>

export const Loading: Story = {}
export const NotFound: Story = { args: { error: new ApiError(404, 'Not found.', {}) } }
export const ServerError: Story = { args: { error: serverError } }
