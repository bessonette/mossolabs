import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Font } from '@/lib/api-client/types'
import { fontUseText } from '@/lib/font-usage'
import { fmtBytes, fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface FontTableProps {
  fonts: readonly Font[]
  /** Without, no delete buttons (a member: owners and admins delete fonts). */
  onDelete?: (font: Font) => void
  className?: string
}

/** A client's fonts: name and weight, where each is used, the file, and who confirmed the licence when. */
export function FontTable({ fonts, onDelete, className }: FontTableProps) {
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Weight</TableHead>
            <TableHead>Used by</TableHead>
            <TableHead className="hidden sm:table-cell">File</TableHead>
            <TableHead className="hidden md:table-cell">Licence confirmed</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {fonts.map((f) => (
            <TableRow key={f.id}>
              <TableCell className="pl-4 font-medium">{f.name}</TableCell>
              <TableCell className="tabular-nums">{f.weight}</TableCell>
              <TableCell className={f.used_by.popups.some((p) => p.live) ? undefined : 'text-muted-foreground'}>{fontUseText(f.used_by)}</TableCell>
              <TableCell className="hidden font-mono text-xs text-muted-foreground uppercase sm:table-cell">
                {f.format} · {fmtBytes(f.size)}
                <span className="block">{f.web_size !== null ? `woff2 · ${fmtBytes(f.web_size)} for sites` : 'woff2 for sites: being made'}</span>
              </TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">
                {f.licence_confirmed_by ? `${f.licence_confirmed_by.name}, ` : ''}
                {fmtDate(f.licence_confirmed_at)}
              </TableCell>
              <TableCell className="pr-4">
                <div className="flex justify-end">
                  {onDelete && (
                    <Button variant="ghost" size="icon-sm" onClick={() => onDelete(f)} aria-label={`Delete ${f.name} ${f.weight}`} title="Delete">
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
