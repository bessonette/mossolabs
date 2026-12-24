import { useMemo, useState } from 'react'
import { ChevronDown, Copy, Download, ImageOff } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Asset } from '@/lib/api-client/types'
import { assembleForExport, downloadFile, fileName, type CountdownLinks, type ExportAssembly, type GoalLinks } from '@/lib/builder'
import { compile, htmlFragment, htmlToText, referencedCountdowns, referencedGoals, type AssembleInput } from '@/lib/mjml'
import { plural } from '@/lib/format'

export interface ExportMenuProps {
  /** What to export: the editor's current (unsaved) state. Assembled without `keepLines`; its `assets` are ignored. */
  source: Omit<AssembleInput, 'keepLines'>
  /** Names the downloaded files ("December offer" → december-offer.html). */
  name: string
  /** The workspace's images. Exports never use their signed links: see `exportAssetUrls`. */
  assets?: readonly Pick<Asset, 'name' | 'public_url'>[]
  /** The workspace's `image_base_url`: where exported images point. Unset, they are the banded copies. */
  imageBaseUrl?: string | null
  /** The workspace's countdowns: an export points `countdown:slug` at the live image. Null: not loaded yet. */
  countdowns?: readonly CountdownLinks[] | null
  /** The workspace's goals: an export points `goal:slug` at the live image. Null: not loaded yet. */
  goals?: readonly GoalLinks[] | null
  /** Go to where the image host is set (offered when an export's images carry the band). */
  onSetImageHost?: () => void
}

const NO_ASSETS: ExportMenuProps['assets'] = []
const NO_COUNTDOWNS: readonly CountdownLinks[] = []
const NO_GOALS: readonly GoalLinks[] = []
const BANDED = 'They carry the preview band until the client’s image host is set.'

/**
 * Copy or download the assembled MJML (blocks, styles, variables and images resolved), the
 * compiled HTML, that HTML without its <html>, <head> and <body> tags (for a provider that takes
 * custom HTML but owns the page), or the plain-text version.
 */
export function ExportMenu({ source, name, assets = NO_ASSETS, imageBaseUrl = null, countdowns = NO_COUNTDOWNS, goals = NO_GOALS, onSetImageHost }: ExportMenuProps) {
  const [open, setOpen] = useState(false)
  // Without the countdowns (or goals) an email that shows one would go out with a broken image: refuse until they load.
  const assembled = (): ExportAssembly | null => {
    const out = assembleForExport(source, assets ?? [], imageBaseUrl, countdowns ?? [], goals ?? [])
    if (countdowns === null && referencedCountdowns(out.mjml).length > 0) {
      toast.error('The client’s countdowns have not loaded yet. Try again in a moment.')
      return null
    }
    if (goals === null && referencedGoals(out.mjml).length > 0) {
      toast.error('The client’s goals have not loaded yet. Try again in a moment.')
      return null
    }
    return out
  }
  // Only while the menu is open: it says whether this export's images carry the band.
  const current = useMemo(() => (open ? assembleForExport(source, assets ?? [], imageBaseUrl, countdowns ?? [], goals ?? []) : null), [open, source, assets, imageBaseUrl, countdowns, goals])

  const notify = (done: string, out: ExportAssembly, extra?: string) => {
    const lines = [extra, out.banded ? `${plural(out.images.length, 'image')} in it. ${BANDED}` : undefined].filter(Boolean)
    const options = {
      description: lines.join(' ') || undefined,
      action: out.banded && onSetImageHost ? { label: 'Set image host', onClick: onSetImageHost } : undefined,
    }
    if (out.banded || extra) toast.warning(done, options)
    else toast.success(done)
  }

  const copyMjml = async () => {
    const out = assembled()
    if (!out) return
    try {
      await navigator.clipboard.writeText(out.mjml)
      notify('Copied the assembled MJML', out)
    } catch {
      toast.error('Could not copy. Download the .mjml file instead.')
    }
  }

  const downloadMjml = () => {
    const out = assembled()
    if (!out) return
    downloadFile(fileName(name, 'mjml'), out.mjml, 'text/plain')
    if (out.banded) notify('Downloaded the MJML', out)
  }

  /** Compile, turn the HTML into what is wanted, then copy or download it. */
  const html = async (what: 'full' | 'fragment' | 'text', how: 'copy' | 'download') => {
    const out = assembled()
    if (!out) return
    const compiled = await compile(out.mjml)
    if (!compiled.html) {
      toast.error('The MJML could not be compiled. Fix the issues first.')
      return
    }
    const content = what === 'full' ? compiled.html : what === 'fragment' ? htmlFragment(compiled.html) : htmlToText(compiled.html)
    const extra = compiled.issues.length ? `It has ${plural(compiled.issues.length, 'MJML issue')}.` : undefined
    const thing = what === 'full' ? 'the HTML' : what === 'fragment' ? 'the HTML without its page tags' : 'the text version'
    if (how === 'copy') {
      try {
        await navigator.clipboard.writeText(content)
        notify(`Copied ${thing}`, what === 'text' ? { ...out, banded: false } : out, extra)
      } catch {
        toast.error('Could not copy. Download the file instead.')
      }
      return
    }
    const file = what === 'text' ? fileName(name, 'txt') : what === 'fragment' ? fileName(name, 'html').replace(/\.html$/, '-body.html') : fileName(name, 'html')
    downloadFile(file, content, what === 'text' ? 'text/plain' : 'text/html')
    if ((out.banded && what !== 'text') || extra) notify(`Downloaded ${thing}`, what === 'text' ? { ...out, banded: false } : out, extra)
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          Export
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-80">
        {current?.banded && (
          <>
            <DropdownMenuLabel className="flex gap-2 text-xs font-normal text-muted-foreground">
              <ImageOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                This email shows {plural(current.images.length, 'image')}. {BANDED}
              </span>
            </DropdownMenuLabel>
            {onSetImageHost && <DropdownMenuItem onSelect={onSetImageHost}>Set image host</DropdownMenuItem>}
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={() => void copyMjml()}>
          <Copy />
          Copy assembled MJML
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={downloadMjml}>
          <Download />
          Download .mjml
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void html('full', 'download')}>
          <Download />
          Download .html
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Without &lt;html&gt;, &lt;head&gt; and &lt;body&gt;, for a provider that takes custom HTML. Its styles come along.
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => void html('fragment', 'copy')}>
          <Copy />
          Copy body HTML
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void html('fragment', 'download')}>
          <Download />
          Download body .html
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void html('text', 'copy')}>
          <Copy />
          Copy text version
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void html('text', 'download')}>
          <Download />
          Download .txt
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
