import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { isApiError } from '@/lib/api'
import type { PopupKind } from '@/lib/api-client/types'
import { POPUP_KIND_DESCRIPTIONS, POPUP_KIND_LABELS, POPUP_KINDS, toOptions } from '@/lib/constants'
import { nameSchema, revalidateLogic, useAppForm } from '@/lib/form'

const schema = z.object({ name: nameSchema(), kind: z.enum(POPUP_KINDS) })

export interface NewPopupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with `{name, kind}`; the caller adds the starter document. */
  onSubmit: (body: { name: string; kind: PopupKind }) => void
  error?: unknown
  isPending?: boolean
}

/** New pop-up: a name and how it sits on the page (the kind can be changed later). */
export function NewPopupDialog({ open, onOpenChange, ...props }: NewPopupDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New pop-up</DialogTitle>
          <DialogDescription>A pop-up or bar for this client's website. It stays a draft until a manager publishes it.</DialogDescription>
        </DialogHeader>
        {open && <NewPopupForm onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function NewPopupForm({ onSubmit, onCancel, error, isPending }: Omit<NewPopupDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const form = useAppForm({
    defaultValues: { name: '', kind: 'modal' as PopupKind },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ name: value.name.trim(), kind: value.kind }),
  })
  const apiError = isApiError(error) ? error : undefined
  const fieldErrors = ['name', 'kind'].some((f) => apiError?.fieldError(f))

  return (
    <form
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && !fieldErrors && <ErrorAlert compact error={error} />}
      <form.AppField name="name">{(f) => <f.TextField label="Name" autoComplete="off" serverError={apiError?.fieldError('name')} />}</form.AppField>
      <form.Subscribe selector={(s) => s.values.kind}>
        {(kind) => (
          <form.AppField name="kind">
            {(f) => (
              <f.SelectField
                label="Kind"
                options={toOptions(POPUP_KINDS, POPUP_KIND_LABELS)}
                description={POPUP_KIND_DESCRIPTIONS[kind]}
                serverError={apiError?.fieldError('kind')}
              />
            )}
          </form.AppField>
        )}
      </form.Subscribe>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Creating…">
            Create pop-up
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
