import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export interface TemplateDetailsProps {
  subject: string
  preheader: string
  onSubjectChange: (value: string) => void
  onPreheaderChange: (value: string) => void
  subjectError?: string
  preheaderError?: string
  className?: string
}

/**
 * A template's subject line and preheader (the inbox's preview text). They go into the email as
 * <mj-title> and <mj-preview> unless the MJML has its own.
 */
export function TemplateDetails({
  subject,
  preheader,
  onSubjectChange,
  onPreheaderChange,
  subjectError,
  preheaderError,
  className,
}: TemplateDetailsProps) {
  const id = useId()
  return (
    <div className={cn('grid gap-3 md:grid-cols-2', className)}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-subject`}>Subject</Label>
        <Input
          id={`${id}-subject`}
          value={subject}
          maxLength={255}
          aria-invalid={!!subjectError}
          onChange={(e) => onSubjectChange(e.target.value)}
          className="h-8"
        />
        {subjectError && <p className="text-sm text-destructive">{subjectError}</p>}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-preheader`}>Preheader</Label>
        <Input
          id={`${id}-preheader`}
          value={preheader}
          maxLength={255}
          placeholder="The line inboxes show after the subject"
          aria-invalid={!!preheaderError}
          onChange={(e) => onPreheaderChange(e.target.value)}
          className="h-8"
        />
        {preheaderError && <p className="text-sm text-destructive">{preheaderError}</p>}
      </div>
    </div>
  )
}
