import { useState } from 'react'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { UsageInvoice } from '@/lib/api-client/types'
import { fmtPeriod, fmtPrice } from '@/lib/billing'

export interface WaiveUsageDialogProps {
  invoice: UsageInvoice | null
  onOpenChange: (open: boolean) => void
  onWaive: (note: string) => void
  isPending?: boolean
  error?: unknown
}

/** Waive a month's overage: a note is required, for the record. */
export function WaiveUsageDialog({ invoice, onOpenChange, onWaive, isPending, error }: WaiveUsageDialogProps) {
  const [note, setNote] = useState('')
  return (
    <Dialog
      open={!!invoice}
      onOpenChange={(open) => {
        if (isPending) return
        if (!open) setNote('')
        onOpenChange(open)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Waive this overage?</DialogTitle>
          {invoice && (
            <DialogDescription>
              {invoice.agency?.name ?? 'The agency'} is not charged {fmtPrice(invoice.amount, invoice.currency)} for {fmtPeriod(invoice.period)}. It shows as “Not charged” on their billing page.
            </DialogDescription>
          )}
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (note.trim()) onWaive(note.trim())
          }}
        >
          {!!error && <ErrorAlert compact error={error} />}
          <div className="flex flex-col gap-2">
            <Label htmlFor="waive-note">Why</Label>
            <Textarea id="waive-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="A crawler on their staging site." />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || !note.trim()}>
              Waive
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
