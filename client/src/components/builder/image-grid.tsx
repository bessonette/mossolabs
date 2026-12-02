import { ExternalLink, Trash2 } from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import type { Asset } from '@/lib/api-client/types'
import { assetRef } from '@/lib/builder'
import { fmtBytes, fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export type ImageGridItem = Pick<Asset, 'id' | 'name' | 'size' | 'width' | 'height' | 'url' | 'public_url'>

export interface ImageGridProps {
  /** By name, as the API lists them. Thumbnails use the clean signed `url`. */
  assets: readonly ImageGridItem[]
  onDelete: (asset: ImageGridItem) => void
  className?: string
}

/** A workspace's images: the picture, its name and `asset:` reference, its size, its public banded copy. */
export function ImageGrid({ assets, onDelete, className }: ImageGridProps) {
  return (
    <ul aria-label="Images" className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-4', className)}>
      {assets.map((a) => (
        <li key={a.id} aria-label={a.name} className="flex min-w-0 flex-col border bg-card">
          <div className="flex aspect-[3/2] items-center justify-center overflow-hidden border-b bg-muted p-3">
            <img src={a.url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="flex flex-col gap-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-medium" title={a.name}>
                {a.name}
              </p>
              <Button variant="ghost" size="icon-xs" onClick={() => onDelete(a)} aria-label={`Delete ${a.name}`} title="Delete">
                <Trash2 />
              </Button>
            </div>
            <div className="flex items-center gap-1">
              <code className="min-w-0 flex-1 truncate border bg-muted px-2 py-1 font-mono text-xs" title={assetRef(a.name)}>
                {assetRef(a.name)}
              </code>
              <CopyButton value={assetRef(a.name)} size="icon-sm" srLabel={`Copy ${assetRef(a.name)}`} />
            </div>
            <p className="text-xs text-muted-foreground">
              {fmtNum(a.width)} × {fmtNum(a.height)} px · {fmtBytes(a.size)}
            </p>
            <a
              href={a.public_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 self-start text-xs underline-offset-4 hover:underline"
            >
              View public copy (with band)
              <ExternalLink className="size-3" aria-hidden />
            </a>
          </div>
        </li>
      ))}
    </ul>
  )
}
