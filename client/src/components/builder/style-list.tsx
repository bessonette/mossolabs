import { Link } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Style } from '@/lib/api-client/types'
import { plural } from '@/lib/format'
import { resolveSettings } from '@/lib/mjml'
import { cn } from '@/lib/utils'

const SWATCHES = ['background', 'surface', 'text', 'primary'] as const

export interface StyleListProps {
  agency: string
  workspace: string
  /** As the API lists them: the brand style first, then the overlays. */
  styles: readonly Style[]
  /** How many templates wear each overlay, by style id. */
  usage?: Readonly<Record<number, number>>
  onDelete: (style: Style) => void
  className?: string
}

/**
 * The brand style (applies to every email) and the overlays a template can wear on top of it,
 * each with its resolved colours and body font.
 */
export function StyleList({ agency, workspace, styles, usage = {}, onDelete, className }: StyleListProps) {
  const brand = styles.find((s) => s.is_base)
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Colours</TableHead>
            <TableHead className="hidden md:table-cell">Body font</TableHead>
            <TableHead className="hidden sm:table-cell">Applies to</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {styles.map((s) => {
            const resolved = s.is_base ? resolveSettings(s.settings) : resolveSettings(brand?.settings, s.settings)
            return (
              <TableRow key={s.id}>
                <TableCell className="pl-4">
                  <div className="flex items-center gap-2">
                    <Link
                      to="/a/$agency/w/$workspace/styles/$style"
                      params={{ agency, workspace, style: String(s.id) }}
                      className="font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                      {s.name}
                    </Link>
                    {s.is_base && <Badge variant="secondary">Brand</Badge>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex gap-1" aria-label={SWATCHES.map((k) => `${k} ${resolved.colors[k]}`).join(', ')} role="img">
                    {SWATCHES.map((k) => (
                      // The swatch colours are the workspace's own data, not app styling.
                      <span key={k} className="size-5 border" style={{ backgroundColor: resolved.colors[k] }} title={`${k}: ${resolved.colors[k]}`} />
                    ))}
                  </div>
                </TableCell>
                <TableCell className="hidden max-w-60 truncate text-muted-foreground md:table-cell">{resolved.fonts.body}</TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  {s.is_base ? 'Every email' : plural(usage[s.id] ?? 0, 'template')}
                </TableCell>
                <TableCell className="pr-4">
                  <div className="flex justify-end">
                    {!s.is_base && (
                      <Button variant="ghost" size="icon-sm" onClick={() => onDelete(s)} aria-label={`Delete ${s.name}`} title="Delete">
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
