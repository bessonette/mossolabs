import { Link } from '@tanstack/react-router'
import { CopyPlus, Trash2 } from 'lucide-react'
import { Spinner } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Style, TemplateSummary } from '@/lib/api-client/types'
import { EMPTY, fmtDate, fmtRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface TemplateTableProps {
  agency: string
  workspace: string
  templates: readonly TemplateSummary[]
  /** The workspace's styles, to name each template's overlay. */
  styles: readonly Pick<Style, 'id' | 'name'>[]
  onDuplicate: (template: TemplateSummary) => void
  onDelete: (template: TemplateSummary) => void
  /** The template being duplicated (its button spins). */
  duplicatingId?: number | null
  className?: string
}

/** A workspace's templates: name (opens the editor), subject, the overlay it wears, last edited. */
export function TemplateTable({
  agency,
  workspace,
  templates,
  styles,
  onDuplicate,
  onDelete,
  duplicatingId,
  className,
}: TemplateTableProps) {
  const styleName = new Map(styles.map((s) => [s.id, s.name]))
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead className="hidden md:table-cell">Subject</TableHead>
            <TableHead>Style</TableHead>
            <TableHead className="hidden sm:table-cell">Last edited</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {templates.map((t) => (
            <TableRow key={t.id}>
              <TableCell className="pl-4">
                <Link
                  to="/a/$agency/w/$workspace/t/$template"
                  params={{ agency, workspace, template: String(t.id) }}
                  className="font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {t.name}
                </Link>
              </TableCell>
              <TableCell className="hidden max-w-80 truncate text-muted-foreground md:table-cell">{t.subject || EMPTY}</TableCell>
              <TableCell className="text-muted-foreground">
                {t.style_id ? (styleName.get(t.style_id) ?? EMPTY) : 'Brand only'}
              </TableCell>
              <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                <time dateTime={t.updated_at} title={fmtDate(t.updated_at, { time: true })}>
                  {fmtRelative(t.updated_at)}
                </time>
              </TableCell>
              <TableCell className="pr-4">
                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onDuplicate(t)}
                    disabled={duplicatingId === t.id}
                    aria-label={`Duplicate ${t.name}`}
                    title="Duplicate"
                  >
                    {duplicatingId === t.id ? <Spinner /> : <CopyPlus />}
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => onDelete(t)} aria-label={`Delete ${t.name}`} title="Delete">
                    <Trash2 />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
