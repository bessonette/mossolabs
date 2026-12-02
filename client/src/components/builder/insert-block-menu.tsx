import { Blocks, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Block } from '@/lib/api-client/types'
import { includeTag } from '@/lib/builder'

export interface InsertBlockMenuProps {
  blocks: readonly Pick<Block, 'id' | 'name' | 'slug'>[]
  /** Called with `<mj-include path="slug" />`, for the editor to insert at the cursor. */
  onInsert: (tag: string) => void
}

/** "Insert block": every block of the workspace, by name; picking one inserts its include tag. */
export function InsertBlockMenu({ blocks, onInsert }: InsertBlockMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <Blocks />
          Insert block
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-80">
        {blocks.length === 0 ? (
          <DropdownMenuLabel className="font-normal text-muted-foreground">No blocks in this workspace yet.</DropdownMenuLabel>
        ) : (
          blocks.map((b) => (
            <DropdownMenuItem key={b.id} onSelect={() => onInsert(includeTag(b.slug))}>
              <span className="truncate">{b.name}</span>
              <span className="ml-auto pl-3 font-mono text-xs text-muted-foreground">{b.slug}</span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
