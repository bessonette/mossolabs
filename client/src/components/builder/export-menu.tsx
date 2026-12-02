import { ChevronDown, Copy, Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { downloadFile, fileName } from '@/lib/builder'
import { assemble, compile, type AssembleInput } from '@/lib/mjml'
import { plural } from '@/lib/format'

export interface ExportMenuProps {
  /** What to export: the editor's current (unsaved) state. Assembled without `keepLines`. */
  source: Omit<AssembleInput, 'keepLines'>
  /** Names the downloaded files ("December offer" → december-offer.html). */
  name: string
}

/** Copy or download the assembled MJML (blocks and styles resolved), or the compiled HTML. */
export function ExportMenu({ source, name }: ExportMenuProps) {
  const assembled = () => assemble({ ...source, keepLines: false }).mjml

  const copyMjml = async () => {
    try {
      await navigator.clipboard.writeText(assembled())
      toast.success('Copied the assembled MJML')
    } catch {
      toast.error('Could not copy. Download the .mjml file instead.')
    }
  }

  const downloadHtml = async () => {
    const { html, issues } = await compile(assembled())
    if (!html) {
      toast.error('The MJML could not be compiled. Fix the issues first.')
      return
    }
    downloadFile(fileName(name, 'html'), html, 'text/html')
    if (issues.length) toast.warning(`Downloaded with ${plural(issues.length, 'MJML issue')}.`)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          Export
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void copyMjml()}>
          <Copy />
          Copy assembled MJML
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => downloadFile(fileName(name, 'mjml'), assembled(), 'text/plain')}>
          <Download />
          Download .mjml
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void downloadHtml()}>
          <Download />
          Download .html
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
