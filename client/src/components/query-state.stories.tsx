import type { Meta, StoryObj } from '@storybook/react-vite'
import { FolderOpen } from 'lucide-react'
import { EmptyState, ErrorAlert, PageLoader, Spinner } from './query-state'
import { Button } from './ui/button'
import { ApiError } from '@/lib/api'

const meta = {
  title: 'Layout/Query states',
  component: PageLoader,
  tags: ['autodocs'],
} satisfies Meta<typeof PageLoader>
export default meta
type Story = StoryObj<typeof meta>

export const Loader: Story = {}
export const LoaderPage: Story = { name: 'Loader (page)', args: { variant: 'page', label: 'Loading workspaces…' } }
export const InlineSpinner: Story = {
  render: () => (
    <Button disabled>
      <Spinner /> Saving…
    </Button>
  ),
}

export const ServerError: Story = {
  render: () => <ErrorAlert error={new ApiError(500, 'Server Error', { message: 'Server Error' })} />,
}
export const ErrorForbidden: Story = {
  name: 'Error (403)',
  render: () => <ErrorAlert error={new ApiError(403, 'This action is unauthorized.', {})} />,
}
export const ErrorValidation: Story = {
  name: 'Error (422 with field errors)',
  render: () => (
    <ErrorAlert
      error={
        new ApiError(422, 'The name field is required. (and 1 more error)', {}, {
          name: ['The name field is required.'],
          status: ['The selected status is invalid.'],
        })
      }
    />
  ),
}
export const ErrorCompact: Story = {
  name: 'Error (compact, in a form)',
  render: () => <ErrorAlert compact error="These credentials do not match our records." />,
}
export const ErrorWithAction: Story = {
  render: () => (
    <ErrorAlert
      title="Could not load workspaces"
      error={new ApiError(503, 'Service unavailable', {})}
      action={<Button size="sm" variant="outline">Try again</Button>}
    />
  ),
}

export const Empty: Story = {
  render: () => (
    <EmptyState
      icon={FolderOpen}
      title="No workspaces yet"
      description="Workspaces you create appear here."
      action={<Button>New workspace</Button>}
    />
  ),
}
export const EmptyPlain: Story = {
  name: 'Empty (plain, inside a card)',
  render: () => <EmptyState variant="plain" title="No activity" description="Changes to this workspace show up here." />,
}
