import { useId, useRef, useState } from 'react'
import { Check, CircleAlert, Clock, ImageUp, X } from 'lucide-react'
import { Spinner } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import type { UploadItem } from '@/hooks/useAssets'
import { assetRef } from '@/lib/builder'
import { ASSET_MAX_BYTES, ASSET_MAX_SIDE, ASSET_TYPE_LABEL, ASSET_TYPES } from '@/lib/constants'
import { fmtBytes, fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface ImageUploadProps {
  /** One row per file picked or dropped, with how its upload went. */
  items: readonly UploadItem[]
  onFiles: (files: File[]) => void
  /** Upload a file again over the image that already has its name. */
  onReplace: (key: string) => void
  onDismiss: (key: string) => void
  /** Clear every finished row. */
  onClear?: () => void
  className?: string
}

/** Drop images here or pick them: several at once, each with its own result. */
export function ImageUpload({ items, onFiles, onReplace, onDismiss, onClear, className }: ImageUploadProps) {
  const input = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const [over, setOver] = useState(false)
  const finished = items.some((i) => i.status !== 'queued' && i.status !== 'uploading')

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div
        className={cn(
          'flex flex-col items-center gap-4 border border-dashed px-5 py-5 text-center transition-colors sm:flex-row sm:text-left',
          over ? 'border-foreground bg-accent' : 'border-muted-foreground/40',
        )}
        onDragEnter={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          const files = [...e.dataTransfer.files]
          if (files.length) onFiles(files)
        }}
      >
        <ImageUp className="size-6 text-muted-foreground" aria-hidden />
        <div className="flex-1">
          <p className="text-sm font-medium">Drop images here, or choose them</p>
          <p id={hintId} className="mt-1 text-xs text-muted-foreground">
            {ASSET_TYPE_LABEL}, up to {fmtBytes(ASSET_MAX_BYTES)} and {fmtNum(ASSET_MAX_SIDE)} px a side.
          </p>
        </div>
        <Button variant="brand" onClick={() => input.current?.click()} aria-describedby={hintId}>
          Choose images
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept={ASSET_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-label="Images to upload"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length) onFiles(files)
          }}
        />
      </div>

      {items.length > 0 && (
        <section aria-label="Uploads" className="border">
          <ul className="divide-y">
            {items.map((item) => (
              <UploadRow key={item.key} item={item} onReplace={onReplace} onDismiss={onDismiss} />
            ))}
          </ul>
          {finished && onClear && (
            <div className="flex justify-end border-t px-3 py-1.5">
              <Button variant="ghost" size="xs" onClick={onClear}>
                Clear finished
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function UploadRow({ item, onReplace, onDismiss }: { item: UploadItem; onReplace: (key: string) => void; onDismiss: (key: string) => void }) {
  const busy = item.status === 'queued' || item.status === 'uploading'
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
      <StatusIcon status={item.status} />
      <span className="min-w-0 truncate font-medium">{item.file.name}</span>
      <span className="text-xs text-muted-foreground">{fmtBytes(item.file.size)}</span>
      <span
        className={cn(
          'min-w-0 flex-1 text-xs',
          item.status === 'failed' || item.status === 'exists' ? 'text-destructive' : 'text-muted-foreground',
        )}
        aria-live="polite"
      >
        {item.status === 'queued' && 'Waiting'}
        {item.status === 'uploading' && 'Uploading…'}
        {item.status === 'done' && item.asset && (
          <>
            Uploaded as <code className="font-mono text-foreground">{assetRef(item.asset.name)}</code>
          </>
        )}
        {(item.status === 'failed' || item.status === 'exists') && item.message}
      </span>
      <span className="ml-auto flex items-center gap-1">
        {item.status === 'exists' && (
          <Button variant="outline" size="xs" onClick={() => onReplace(item.key)}>
            Replace
          </Button>
        )}
        {!busy && (
          <Button variant="ghost" size="icon-xs" onClick={() => onDismiss(item.key)} aria-label={`Dismiss ${item.file.name}`}>
            <X />
          </Button>
        )}
      </span>
    </li>
  )
}

function StatusIcon({ status }: { status: UploadItem['status'] }) {
  if (status === 'uploading') return <Spinner className="size-4 text-muted-foreground" />
  if (status === 'queued') return <Clock className="size-4 text-muted-foreground" aria-hidden />
  if (status === 'done') return <Check className="size-4" aria-hidden />
  return <CircleAlert className="size-4 text-destructive" aria-hidden />
}
