import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GrantsDialog } from './grants-dialog'
import { grantsFixture, serverError, staffAgenciesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Staff/GrantsDialog',
  component: GrantsDialog,
  tags: ['autodocs'],
  args: {
    open: true,
    onOpenChange: fn(),
    agency: staffAgenciesFixture[1],
    grants: grantsFixture,
    onGrant: fn(),
    onRevoke: fn(),
  },
} satisfies Meta<typeof GrantsDialog>
export default meta
type Story = StoryObj<typeof meta>

/** Northwind Studio, comped on Agency. */
export const Default: Story = {}
/** An agency on its trial that never had a grant. */
export const NoGrants: Story = { args: { agency: staffAgenciesFixture[0], grants: [] } }
export const Loading: Story = { args: { grants: undefined, isLoading: true } }
export const LoadFailed: Story = { args: { grants: undefined, loadError: serverError } }
export const Granting: Story = { args: { isGranting: true } }
