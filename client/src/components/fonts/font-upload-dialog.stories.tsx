import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { FontUploadDialog } from './font-upload-dialog'
import { validationError } from '@/lib/fixtures'
import { ApiError } from '@/lib/api'

const meta = {
  title: 'Fonts/FontUploadDialog',
  component: FontUploadDialog,
  args: { open: true, onOpenChange: fn(), onUpload: fn() },
} satisfies Meta<typeof FontUploadDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Uploading: Story = { args: { isPending: true } }
/** The server read the file and it is not a font. */
export const NotAFont: Story = { args: { error: validationError({ file: 'This is not a font file we can use. Upload a TTF or OTF file.' }) } }
export const NameTaken: Story = { args: { error: validationError({ name: 'This client already has a font by that name at that weight.' }) } }
export const NotAManager: Story = { args: { error: new ApiError(403, 'Only owners and admins add a client’s fonts: they confirm the agency holds the licence.', {}) } }
