import { Pause, SlidersHorizontal, Upload } from 'lucide-react'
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
  onPublish: () => void
  onPause: () => void
  pending?: 'publish' | 'pause'
}

/** Where the pop-up stands on the client's site, its display rules, and Publish / Pause. */
export function PublishControls({ popup, dirty, canPublish, onRules, onPublish, onPause, pending }: PublishControlsProps) {
  const live = popup.status === 'live'
  const behind = popup.has_unpublished_changes
  const upToDate = live && !behind && !dirty
  const publishTitle = dirty ? 'Save your changes first: publishing puts the saved pop-up on the site.' : upToDate ? 'The site shows the saved pop-up.' : undefined

  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge kind="popup" value={popup.status} />
      {popup.published_at && (
        <span className="text-sm whitespace-nowrap text-muted-foreground" title={popup.published_by ? `Published by ${popup.published_by.name}` : undefined}>
          {live && behind ? 'Changes not live' : `Version ${popup.version}, ${fmtRelative(popup.published_at)}`}
        </span>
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
