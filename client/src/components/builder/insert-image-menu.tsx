import { Link } from '@tanstack/react-router'
import { ChevronDown, Image as ImageIcon, ImagePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Asset } from '@/lib/api-client/types'
import { imageTag } from '@/lib/builder'
import { fmtNum } from '@/lib/format'

export interface InsertImageMenuProps {
  /** The workspace's images. Thumbnails use the clean signed `url`. */
  assets: readonly Pick<Asset, 'id' | 'name' | 'url' | 'width' | 'height'>[]
  /** Called with `<mj-image src="asset:NAME" alt="" />`, for the editor to insert at the cursor. */
  onInsert: (tag: string) => void
  /** For the link to the workspace's Images tab. */
  agency: string
  workspace: string
}

/** "Insert image": every image of the workspace; picking one inserts an mj-image that refers to it by name. */
export function InsertImageMenu({ assets, onInsert, agency, workspace }: InsertImageMenuProps) {
  const images = (
    <Link to="/a/$agency/w/$workspace/images" params={{ agency, workspace }}>
      <ImagePlus />
      {assets.length ? 'Manage images' : 'Upload images'}
    </Link>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <ImageIcon />
          Insert image
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 max-w-80">
        {assets.length === 0 ? (
          <DropdownMenuLabel className="font-normal text-muted-foreground">No images in this workspace yet.</DropdownMenuLabel>
        ) : (
          assets.map((a) => (
            <DropdownMenuItem key={a.id} onSelect={() => onInsert(imageTag(a.name))}>
              <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden bg-muted">
                <img src={a.url} alt="" className="max-h-full max-w-full object-contain" />
              </span>
              <span className="min-w-0 truncate">{a.name}</span>
              <span className="ml-auto pl-3 text-xs text-muted-foreground tabular-nums">
                {fmtNum(a.width)} × {fmtNum(a.height)}
              </span>
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>{images}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
