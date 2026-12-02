import { cn } from '@/lib/utils'

export interface SectionHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  /** An h2: the section of a page whose h1 is above it (a workspace's Templates, Blocks…). */
  title: React.ReactNode
  description?: React.ReactNode
  /** Right-aligned actions, e.g. the section's "New …" button. */
  actions?: React.ReactNode
}

/** The heading row of a section inside a page: `text-base font-semibold`, under the page's PageHeader. */
export function SectionHeader({ title, description, actions, className, ...props }: SectionHeaderProps) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3', className)} {...props}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
