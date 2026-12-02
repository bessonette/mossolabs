import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ErrorAlert, Spinner } from '@/components/query-state'

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  /** The confirm button's label, a verb: "Delete workspace", "Revoke invite". */
  confirmLabel: string
  onConfirm: () => void
  /** `destructive` for deletes / revokes. */
  variant?: 'default' | 'destructive'
  isPending?: boolean
  /** The mutation's error, shown in the dialog (e.g. the server's 422). */
  error?: unknown
}

/**
 * "Are you sure?" for one action. Controlled: the caller opens it, runs the mutation in
 * `onConfirm` and closes it on success (so a failure stays visible here).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  variant = 'default',
  isPending,
  error,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {!!error && <ErrorAlert compact error={error} />}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button variant={variant} onClick={onConfirm} disabled={isPending}>
            {isPending && <Spinner />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
