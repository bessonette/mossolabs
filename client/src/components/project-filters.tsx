import { Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS, toOptions, type ProjectStatus } from '@/lib/constants'
import { cn } from '@/lib/utils'

export interface ProjectFiltersProps {
  q: string
  status: ProjectStatus | undefined
  onQChange: (q: string) => void
  onStatusChange: (status: ProjectStatus | undefined) => void
  className?: string
}

/**
 * Search box + status select for the projects list. Controlled: the route keeps both in the URL
 * (`?q=&status=`), so every filtered view is a link.
 */
export function ProjectFilters({ q, status, onQChange, onStatusChange, className }: ProjectFiltersProps) {
  return (
    <div role="search" className={cn('flex flex-wrap items-center gap-2', className)}>
      <div className="relative w-full sm:w-72">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => onQChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && q && onQChange('')}
          placeholder="Search projects…"
          aria-label="Search projects"
          className="pl-8"
        />
      </div>
      <NativeSelect
        aria-label="Filter by status"
        value={status ?? ''}
        onChange={(e) => onStatusChange((e.target.value || undefined) as ProjectStatus | undefined)}
        placeholder="All statuses"
        options={toOptions(PROJECT_STATUSES, PROJECT_STATUS_LABELS)}
        className="w-40"
      />
      {(q || status) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onQChange('')
            onStatusChange(undefined)
          }}
        >
          <X />
          Clear
        </Button>
      )}
    </div>
  )
}
