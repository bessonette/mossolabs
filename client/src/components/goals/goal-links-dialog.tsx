import { Link2Off } from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { Goal, GoalLink, GoalUpdate, StoreGoalLinkBody } from '@/lib/api-client/types'
import { fmtDate, fmtRelative } from '@/lib/format'
import { GoalLinkForm } from './goal-link-form'
import { GoalUpdateList } from './goal-update-list'

export interface GoalLinksDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal: Goal | null
  links?: readonly GoalLink[]
  updates?: readonly GoalUpdate[]
  /** The lists are loading, or failed. */
  isLoading?: boolean
  loadError?: unknown
  /** Owners and admins make and turn off links (the API enforces it). */
  canManage: boolean
  /** The link just made: its `url` is shown this once. */
  created?: GoalLink | null
  onCreate: (body: StoreGoalLinkBody) => void
  createError?: unknown
  creating?: boolean
  onTurnOff: (link: GoalLink) => void
  onRestore: (update: GoalUpdate) => void
  restoring?: number | null
  actionError?: unknown
}

/**
 * A goal's update links: private links that let someone at the client change the goal's total and
 * supporter count with no account, and the changes made through them, each one restorable.
 */
export function GoalLinksDialog({ open, onOpenChange, goal, links, updates, isLoading, loadError, canManage, created, onCreate, createError, creating, onTurnOff, onRestore, restoring, actionError }: GoalLinksDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Update links{goal ? `: ${goal.name}` : ''}</DialogTitle>
          <DialogDescription>
            A private link lets someone at the client change this goal’s total and supporter count, without an account. Nothing else: not the target, the
            look or anything else in Mosso Labs.
          </DialogDescription>
        </DialogHeader>

        {!!actionError && <ErrorAlert compact error={actionError} />}

        {created?.url && (
          <div className="flex flex-col gap-2 border border-foreground p-4">
            <p className="text-sm font-medium">Copy the link for “{created.name}” now. It is shown once.</p>
            <div className="flex gap-2">
              <Input readOnly value={created.url} aria-label={`Update link for ${created.name}`} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <CopyButton value={created.url} label="Copy" />
            </div>
            <p className="text-xs text-muted-foreground">Anyone with it can change the numbers. If it is shared further than you meant, turn it off below and make another.</p>
          </div>
        )}

        {isLoading ? (
          <PageLoader />
        ) : loadError ? (
          <ErrorAlert error={loadError} />
        ) : (
          <>
            <section className="flex flex-col gap-3">
              <h3 className="font-mono text-xs tracking-wide text-muted-foreground uppercase">Links</h3>
              {links && links.length > 0 ? (
                <ul className="divide-y border">
                  {links.map((l) => (
                    <li key={l.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{l.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {l.last_used_at ? `Last used ${fmtRelative(l.last_used_at)}` : 'Not used yet'}
                          {' · '}
                          {l.expired ? `Ended ${fmtDate(l.expires_at)}` : l.expires_at ? `Works until ${fmtDate(l.expires_at)}` : 'No end date'}
                          {l.created_by ? ` · Made by ${l.created_by.name}` : ''}
                        </p>
                      </div>
                      {canManage && (
                        <Button variant="ghost" size="sm" onClick={() => onTurnOff(l)} aria-label={`Turn off the link for ${l.name}`}>
                          <Link2Off />
                          Turn off
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No links yet.</p>
              )}
              {canManage ? (
                <GoalLinkForm onSubmit={onCreate} error={createError} isPending={creating} className="mt-2" />
              ) : (
                <p className="text-sm text-muted-foreground">Owners and admins make and turn off links.</p>
              )}
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="font-mono text-xs tracking-wide text-muted-foreground uppercase">Recent changes</h3>
              {goal && (
                <GoalUpdateList
                  changes={updates ?? []}
                  format={goal.format}
                  currency={goal.currency}
                  restoring={restoring}
                  onRestore={(c) => {
                    const update = updates?.find((u) => u.id === c.id)
                    if (update) onRestore(update)
                  }}
                />
              )}
            </section>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
