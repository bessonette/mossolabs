import { BarChart3, Pause, SlidersHorizontal, Upload } from 'lucide-react'
import { Spinner } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import type { Popup } from '@/lib/api-client/types'
import { fmtRelative } from '@/lib/format'

export interface PublishControlsProps {
  popup: Pick<Popup, 'status' | 'version' | 'published_at' | 'published_by' | 'has_unpublished_changes'>
  /** Unsaved edits in the editor: publishing takes the saved draft, so save first. */
  dirty: boolean
  /** Owners and admins. The API decides; this only hides buttons a member could not use. */
  canPublish: boolean
  onRules: () => void
  /** Its numbers on the site; offered once it has been published. */
  onStats: () => void
  onPublish: () => void
  onPause: () => void
  pending?: 'publish' | 'pause'
}

/** Where the pop-up stands on the client's site, its display rules, and Publish / Pause. */
export function PublishControls({ popup, dirty, canPublish, onRules, onStats, onPublish, onPause, pending }: PublishControlsProps) {
  const live = popup.status === 'live'
  const behind = popup.has_unpublished_changes
  const upToDate = live && !behind && !dirty
  const published = popup.published_at
    ? `Version ${popup.version}, published ${fmtRelative(popup.published_at)}${popup.published_by ? ` by ${popup.published_by.name}` : ''}`
    : undefined
  const publishTitle = dirty ? 'Save your changes first: publishing puts the saved pop-up on the site.' : upToDate ? 'The site shows the saved pop-up.' : undefined

  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge kind="popup" value={popup.status} title={published} />
      {popup.published_at && live && behind && <span className="text-sm whitespace-nowrap text-muted-foreground">Changes not live</span>}
      {/* On narrower screens the badge's tooltip says it, so the toolbar keeps to one row. */}
      {popup.published_at && !(live && behind) && (
        <span className="hidden text-sm whitespace-nowrap text-muted-foreground 2xl:inline" title={published}>
          Version {popup.version}, {fmtRelative(popup.published_at)}
        </span>
      )}
      {popup.published_at && (
        <Button variant="outline" size="sm" onClick={onStats}>
          <BarChart3 />
          Stats
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={onRules}>
        <SlidersHorizontal />
        Display rules
      </Button>
      {canPublish && live && (
        <Button variant="outline" size="sm" onClick={onPause} disabled={!!pending}>
          {pending === 'pause' ? <Spinner className="size-3.5" /> : <Pause />}
          Pause
        </Button>
      )}
      {canPublish && (
        <Button size="sm" onClick={onPublish} disabled={!!pending || dirty || upToDate} title={publishTitle}>
          {pending === 'publish' ? <Spinner className="size-3.5" /> : <Upload />}
          {live ? 'Publish changes' : 'Publish'}
        </Button>
      )}
    </div>
  )
}
