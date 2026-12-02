import { ConfirmDialog } from '@/components/confirm-dialog'

export interface UnsavedChangesDialogProps {
  open: boolean
  /** Stay on the page (the navigation is cancelled). */
  onStay: () => void
  /** Leave and lose the changes. */
  onLeave: () => void
}

/** Asked when leaving an editor with unsaved changes (see useUnsavedChangesGuard). */
export function UnsavedChangesDialog({ open, onStay, onLeave }: UnsavedChangesDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => !o && onStay()}
      title="Leave without saving?"
      description="Your changes since the last save will be lost."
      confirmLabel="Leave"
      variant="destructive"
      onConfirm={onLeave}
    />
  )
}
