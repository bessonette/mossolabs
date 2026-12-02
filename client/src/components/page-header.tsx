import { cn } from '@/lib/utils'

export interface PageHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode
  description?: React.ReactNode
  /** Under the description, inside the title block: e.g. badges or "Updated 3 days ago". Not inside the <p>. */
  meta?: React.ReactNode
  /** Right-aligned actions (buttons, links), bottom-aligned with the title block. */
  actions?: React.ReactNode
  /** Rendered above the title, e.g. a breadcrumb or a "← Workspaces" link. */
  eyebrow?: React.ReactNode
  /** `default` is the page h1; `sm` for centred auth cards and wizards. */
  size?: 'default' | 'sm'
  align?: 'start' | 'center'
}

/**
 * The one h1 on a page. Heading scale for the app:
 *   page title  — this component (serif, text-4xl; text-3xl for `size="sm"`). "Serif for saying."
 *                 For a tempo word, pass `<>Email, <em>più mosso.</em></>`: italic is reserved for those.
 *   section     — CardTitle / `text-base font-semibold`
 */
export function PageHeader({
  title,
  description,
  meta,
  actions,
  eyebrow,
  size = 'default',
  align = 'start',
  className,
  ...props
}: PageHeaderProps) {
  const centered = align === 'center'
  return (
    <div
      className={cn(
        'mb-6 flex flex-wrap gap-x-6 gap-y-4',
        centered ? 'flex-col items-center text-center' : 'items-end justify-between',
        className,
      )}
      {...props}
    >
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 text-sm text-muted-foreground">{eyebrow}</div>}
        <h1
          className={cn(
            'min-w-0 font-serif leading-[1.1] font-normal text-balance text-foreground',
            size === 'sm' ? 'text-3xl' : 'text-4xl',
          )}
        >
          {title}
        </h1>
        {description && (
          <p className={cn('mt-2 text-muted-foreground', centered && 'text-balance')}>{description}</p>
        )}
        {meta && <div className={cn('mt-3', centered && 'flex justify-center')}>{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
