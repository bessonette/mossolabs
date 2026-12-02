import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { ApiToken } from '@/lib/api-client/types'
import { EMPTY, fmtDate, fmtRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface ApiTokensTableProps {
  tokens: readonly ApiToken[]
  /** Revoke a token; the page confirms first. */
  onRevoke: (token: ApiToken) => void
  /** "Now", for the expired mark and relative times (fixed in stories). */
  now?: Date
  className?: string
}

/** My API tokens: name, agency, created, last used, expires (marked once past), revoke. */
export function ApiTokensTable({ tokens, onRevoke, now = new Date(), className }: ApiTokensTableProps) {
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Agency</TableHead>
            <TableHead className="hidden md:table-cell">Created</TableHead>
            <TableHead>Last used</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tokens.map((t) => {
            const expired = !!t.expires_at && new Date(t.expires_at).getTime() <= now.getTime()
            return (
              <TableRow key={t.id} data-token-id={t.id}>
                <TableCell className="max-w-48 truncate pl-4 font-medium" title={t.name}>
                  {t.name}
                </TableCell>
                <TableCell className="text-muted-foreground">{t.agency?.name ?? EMPTY}</TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{fmtDate(t.created_at)}</TableCell>
                <TableCell className="text-muted-foreground" title={t.last_used_at ? fmtDate(t.last_used_at, { time: true }) : undefined}>
                  {t.last_used_at ? fmtRelative(t.last_used_at, now) : 'Never'}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {expired ? (
                    <Badge variant="outline" title={fmtDate(t.expires_at, { time: true })}>
                      Expired
                    </Badge>
                  ) : t.expires_at ? (
                    fmtDate(t.expires_at)
                  ) : (
                    'Never'
                  )}
                </TableCell>
                <TableCell className="pr-4 text-right">
                  <Button variant="ghost" size="sm" onClick={() => onRevoke(t)} aria-label={`Revoke ${t.name}`}>
                    Revoke
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
