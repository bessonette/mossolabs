import { Link } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Block } from '@/lib/api-client/types'
import { includeTag } from '@/lib/builder'
import { EMPTY } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface BlockTableProps {
  agency: string
  workspace: string
  blocks: readonly Pick<Block, 'id' | 'name' | 'slug' | 'description'>[]
  onDelete: (block: Pick<Block, 'id' | 'name' | 'slug'>) => void
  className?: string
}

/** A workspace's blocks: name (opens the editor), the tag that includes it (with a copy button), description. */
export function BlockTable({ agency, workspace, blocks, onDelete, className }: BlockTableProps) {
  return (
    <div className={cn('rounded-xl border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Include with</TableHead>
            <TableHead className="hidden md:table-cell">Description</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {blocks.map((b) => (
            <TableRow key={b.id}>
              <TableCell className="pl-4">
                <Link
                  to="/a/$agency/w/$workspace/blocks/$block"
                  params={{ agency, workspace, block: String(b.id) }}
                  className="font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {b.name}
                </Link>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1">
                  <code className="font-mono text-xs text-muted-foreground">{includeTag(b.slug)}</code>
                  <CopyButton value={includeTag(b.slug)} variant="ghost" size="icon-xs" srLabel={`Copy the include tag of ${b.name}`} />
                </div>
              </TableCell>
              <TableCell className="hidden max-w-80 truncate text-muted-foreground md:table-cell">{b.description || EMPTY}</TableCell>
              <TableCell className="pr-4">
                <div className="flex justify-end">
                  <Button variant="ghost" size="icon-sm" onClick={() => onDelete(b)} aria-label={`Delete ${b.name}`} title="Delete">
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
