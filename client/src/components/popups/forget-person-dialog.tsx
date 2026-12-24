import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import { revalidateLogic, useAppForm } from '@/lib/form'

const schema = z.object({ email: z.string().trim().min(1, 'Enter an email address.').email('Enter a valid email address.') })

export interface ForgetPersonDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The client's name, for the description. */
  client: string
  onSubmit: (email: string) => void
  error?: unknown
  isPending?: boolean
}

/** Delete everything one person sent this client's forms (a request to be forgotten), held-back sign-ups too. */
export function ForgetPersonDialog({ open, onOpenChange, client, onSubmit, error, isPending }: ForgetPersonDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete a person’s sign-ups</DialogTitle>
          <DialogDescription>
            Every sign-up from this address to {client}’s pop-ups is deleted, including any held back by the plan. This can’t be undone.
          </DialogDescription>
        </DialogHeader>
        {open && <ForgetForm onSubmit={onSubmit} onCancel={() => onOpenChange(false)} error={error} isPending={isPending} />}
      </DialogContent>
    </Dialog>
  )
}

function ForgetForm({ onSubmit, onCancel, error, isPending }: { onSubmit: (email: string) => void; onCancel: () => void; error?: unknown; isPending?: boolean }) {
  const form = useAppForm({
    defaultValues: { email: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit(value.email.trim()),
  })
  const emailError = isApiError(error) ? error.fieldError('email') : undefined

  return (
    <form
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && !emailError && <ErrorAlert compact error={error} />}
      <form.AppField name="email">{(f) => <f.TextField label="Email address" type="email" autoComplete="off" serverError={emailError} />}</form.AppField>
      <div className="flex flex-wrap gap-2">
        <form.AppForm>
          <form.SubmitButton variant="destructive" isPending={isPending} pendingLabel="Deleting…">
            Delete their sign-ups
          </form.SubmitButton>
        </form.AppForm>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
