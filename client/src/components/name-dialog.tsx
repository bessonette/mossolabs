import { NameForm } from '@/components/name-form'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface NameDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  /** The field's label, e.g. "Template name". */
  label: string
  /** The submit button, a verb: "Create template". */
  submitLabel: string
  onSubmit: (body: { name: string }) => void
  error?: unknown
  isPending?: boolean
}

/** "New …" that only needs a name (a template, an overlay): NameForm in a dialog. */
export function NameDialog({ open, onOpenChange, title, description, label, submitLabel, onSubmit, error, isPending }: NameDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {/* Remounted on every open, so it starts empty. */}
        {open && (
          <NameForm
            label={label}
            submitLabel={submitLabel}
            onSubmit={onSubmit}
            onCancel={() => onOpenChange(false)}
            error={error}
            isPending={isPending}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
