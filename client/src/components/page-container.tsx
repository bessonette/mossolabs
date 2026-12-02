import { cn } from '@/lib/utils'

/**
 * Content widths. Pick by what the page holds, not by taste:
 *  - `full`   lists, dashboards, tables
 *  - `wide`   detail pages with a sidebar or multi-column body (max-w-6xl)
 *  - `narrow` settings / management pages made of stacked cards (max-w-3xl)
 *  - `form`   single-column create/edit forms and wizards (max-w-xl)
 */
export type PageWidth = 'full' | 'wide' | 'narrow' | 'form'

const WIDTHS: Record<PageWidth, string> = {
  full: '',
  wide: 'max-w-6xl',
  narrow: 'max-w-3xl',
  form: 'max-w-xl',
}

/**
 * Shared horizontal gutter and 1600px cap: 16px on phones, 32px from `sm`, 48px from `xl`.
 * The top bar and footer use the same string so content lines up with the app name.
 */
export const PAGE_GUTTER = 'mx-auto w-full max-w-[1600px] px-4 sm:px-8 xl:px-12'

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  width?: PageWidth
  /** Centre the constrained column instead of aligning it with the app name (left). */
  centered?: boolean
}

/**
 * The outer wrapper for every routed page: one gutter, one vertical rhythm, four widths.
 * Narrower widths stay left-aligned under the app name by default.
 */
export function PageContainer({ width = 'full', centered, className, children, ...props }: PageContainerProps) {
  return (
    <div className={cn(PAGE_GUTTER, 'pt-8 pb-16')} {...props}>
      <div className={cn(WIDTHS[width], centered && 'mx-auto', className)}>{children}</div>
    </div>
  )
}
