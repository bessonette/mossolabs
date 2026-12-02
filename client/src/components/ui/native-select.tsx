import * as React from 'react'
import { ChevronDownIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Option } from '@/lib/constants'

export interface NativeSelectProps extends Omit<React.ComponentProps<'select'>, 'size'> {
  options?: readonly Option[]
  /** Rendered as a first option with value "" (e.g. "All statuses"). */
  placeholder?: string
  /** `sm` (32px) sits in dense rows; default (36px) matches Button and Input. */
  size?: 'sm' | 'default'
}

/**
 * The app's styled native <select>, matching shadcn's Input. Native so it works on every device
 * (and in forms and e2e tests) with no extra dependency. Takes `options` or <option> children:
 *
 *   <NativeSelect options={toOptions(PROJECT_STATUSES, PROJECT_STATUS_LABELS)} placeholder="All statuses" />
 */
function NativeSelect({ className, options, placeholder, size = 'default', children, ...props }: NativeSelectProps) {
  // `className` sizes the WRAPPER (`w-40`, `sm:w-56`), so the chevron stays inside the box; the
  // <select> always fills it.
  return (
    <div className={cn('relative', className)} data-slot="native-select-wrapper">
      <select
        data-slot="native-select"
        className={cn(
          'w-full min-w-0 cursor-pointer appearance-none rounded-md border border-input bg-transparent pr-8 pl-3 text-sm shadow-xs transition-[color,box-shadow] outline-none dark:bg-input/30',
          'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
          'aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40',
          'disabled:cursor-not-allowed disabled:opacity-50',
          '[&>option]:bg-popover [&>option]:text-popover-foreground',
          size === 'sm' ? 'h-8' : 'h-9',
        )}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options?.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}

export { NativeSelect }
