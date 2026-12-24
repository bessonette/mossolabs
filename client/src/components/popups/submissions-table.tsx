import { Check, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { FormSubmission } from '@/lib/api-client/types'
import { fmtDate, fmtRelative } from '@/lib/format'
import { answerText, consentOf, otherAnswers } from '@/lib/submissions'
import { cn } from '@/lib/utils'

export interface SubmissionsTableProps {
  submissions: readonly FormSubmission[]
  /** Managers only: without it, no delete buttons. */
  onDelete?: (submission: FormSubmission) => void
  /** Hide the pop-up column (the list is one pop-up's). */
  hidePopup?: boolean
  /** For "2 hours ago"; stories pass a fixed date. */
  now?: Date
  className?: string
}

/** A client's sign-ups: who, their answers, from which pop-up, whether they agreed to emails, when. */
export function SubmissionsTable({ submissions, onDelete, hidePopup, now, className }: SubmissionsTableProps) {
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Email</TableHead>
            <TableHead className="hidden md:table-cell">Answers</TableHead>
            {!hidePopup && <TableHead className="hidden lg:table-cell">Pop-up</TableHead>}
            <TableHead>Consent</TableHead>
            <TableHead className={cn(!onDelete && 'pr-4')}>Signed up</TableHead>
            {onDelete && (
              <TableHead className="pr-4 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {submissions.map((s) => {
            const answers = otherAnswers(s)
            return (
              <TableRow key={s.id}>
                <TableCell className="pl-4 font-medium">
                  {s.email}
                  {s.page && <div className="font-mono text-xs font-normal text-muted-foreground">{s.page}</div>}
                </TableCell>
                <TableCell className="hidden max-w-80 md:table-cell">
                  {answers.length ? (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                      {answers.map((f) => (
                        <div key={f.id} className="contents">
                          <dt className="text-muted-foreground">{f.label}</dt>
                          <dd className="truncate" title={answerText(f)}>
                            {answerText(f)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <span className="text-muted-foreground">None</span>
                  )}
                </TableCell>
                {!hidePopup && <TableCell className="hidden text-muted-foreground lg:table-cell">{s.popup_name}</TableCell>}
                <TableCell>
                  {consentOf(s) === 'agreed' ? (
                    <span className="inline-flex items-center gap-1.5 text-sm" title={`“${s.consent_text}” on ${fmtDate(s.consented_at, { time: true })}`}>
                      <Check className="size-4" aria-hidden />
                      Agreed
                    </span>
                  ) : consentOf(s) === 'declined' ? (
                    <span className="inline-flex items-center gap-1.5 text-sm" title={`Left unticked: “${s.fields.find((f) => f.type === 'consent')?.label ?? ''}”`}>
                      <X className="size-4" aria-hidden />
                      Declined
                    </span>
                  ) : (
                    <span className="text-sm text-muted-foreground">Not asked</span>
                  )}
                </TableCell>
                <TableCell className={cn('whitespace-nowrap text-muted-foreground', !onDelete && 'pr-4')} title={fmtDate(s.created_at, { time: true })}>
                  {fmtRelative(s.created_at, now)}
                </TableCell>
                {onDelete && (
                  <TableCell className="pr-4">
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon-sm" onClick={() => onDelete(s)} aria-label={`Delete the sign-up from ${s.email}`} title="Delete">
                        <Trash2 />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
