import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TemplateTable } from './template-table'
import { stylesFixture, templatesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/TemplateTable',
  component: TemplateTable,
  tags: ['autodocs'],
  args: {
    agency: 'northwind-studio',
    workspace: 'aurora-coffee',
    templates: templatesFixture,
    styles: stylesFixture,
    onDuplicate: fn(),
    onDelete: fn(),
  },
} satisfies Meta<typeof TemplateTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Duplicating: Story = { args: { duplicatingId: 1 } }
