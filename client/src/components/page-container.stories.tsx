import type { Meta, StoryObj } from '@storybook/react-vite'
import { PageContainer } from './page-container'
import { PageHeader } from './page-header'

const meta = {
  title: 'Layout/PageContainer',
  component: PageContainer,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    width: 'full',
    children: (
      <>
        <PageHeader title="Workspaces" description="The width follows what the page holds." />
        <div className="h-40 rounded-xl border border-dashed bg-muted/40" />
      </>
    ),
  },
} satisfies Meta<typeof PageContainer>
export default meta
type Story = StoryObj<typeof meta>

export const Full: Story = {}
export const Wide: Story = { args: { width: 'wide' } }
export const Narrow: Story = { args: { width: 'narrow' } }
export const Form: Story = { args: { width: 'form' } }
export const FormCentered: Story = { name: 'Form, centred', args: { width: 'form', centered: true } }
