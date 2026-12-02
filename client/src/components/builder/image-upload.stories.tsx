import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ImageUpload } from './image-upload'
import type { UploadItem } from '@/hooks/useAssets'
import { assetFixture } from '@/lib/fixtures'

const file = (name: string, size: number, type = 'image/png') => {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

const items: UploadItem[] = [
  { key: '1', file: file('hero.jpg', 22_630, 'image/jpeg'), status: 'done', asset: assetFixture },
  {
    key: '2',
    file: file('beans close-up.png', 1_482_113),
    status: 'exists',
    message: 'An image named beans-close-up.png already exists. Replace it, or use another name.',
  },
  { key: '3', file: file('team.png', 3_200_000), status: 'failed', message: 'The image is 3.1 MB. Keep it under 2 MB.' },
  { key: '4', file: file('logo.svg', 2_048, 'image/svg+xml'), status: 'failed', message: 'Upload a JPEG, PNG, GIF or WebP image.' },
  { key: '5', file: file('banner.webp', 412_000, 'image/webp'), status: 'uploading' },
  { key: '6', file: file('footer.gif', 9_000, 'image/gif'), status: 'queued' },
]

const meta = {
  title: 'Builder/ImageUpload',
  component: ImageUpload,
  tags: ['autodocs'],
  args: { items: [], onFiles: fn(), onReplace: fn(), onDismiss: fn(), onClear: fn() },
} satisfies Meta<typeof ImageUpload>
export default meta
type Story = StoryObj<typeof meta>

/** Nothing picked yet: the drop zone and its limits. */
export const Empty: Story = {}
/** One row per file: uploaded, a name already in use (Replace), too large, wrong type, uploading, waiting. */
export const Results: Story = { args: { items } }
