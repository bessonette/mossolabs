import { ASSET_QUOTA_BYTES } from '@/lib/constants'
import { fmtBytes } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface ImageUsageProps {
  /** Bytes the workspace's images take up. */
  used: number
  /** Bytes allowed; defaults to the workspace quota. */
  quota?: number
  className?: string
}

/** "12.4 MB of 50 MB" with a bar. */
export function ImageUsage({ used, quota = ASSET_QUOTA_BYTES, className }: ImageUsageProps) {
  const share = quota > 0 ? Math.min(1, used / quota) : 0
  const label = `${fmtBytes(used)} of ${fmtBytes(quota)}`
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div
        role="meter"
        aria-label="Image storage"
        aria-valuemin={0}
        aria-valuemax={quota}
        aria-valuenow={Math.min(used, quota)}
        aria-valuetext={label}
        className="h-1.5 w-40 overflow-hidden bg-muted"
      >
        <div className={cn('h-full', share >= 0.9 ? 'bg-destructive' : 'bg-foreground')} style={{ width: `${share * 100}%` }} />
      </div>
      <span className="text-sm text-muted-foreground tabular-nums">{label}</span>
    </div>
  )
}
