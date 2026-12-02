import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TemplateDetails } from './template-details'

const meta = {
  title: 'Builder/TemplateDetails',
  component: TemplateDetails,
  tags: ['autodocs'],
  args: {
    subject: 'Welcome to Aurora Coffee',
    preheader: 'Your first bag ships this week.',
    onSubjectChange: fn(),
    onPreheaderChange: fn(),
  },
} satisfies Meta<typeof TemplateDetails>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Empty: Story = { args: { subject: '', preheader: '' } }
export const WithError: Story = { args: { subjectError: 'The subject field must not be greater than 255 characters.' } }
