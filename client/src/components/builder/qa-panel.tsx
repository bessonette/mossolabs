import { useState } from 'react'
import { AlertTriangle, CircleCheck, CircleX, Download, ExternalLink, Image as ImageIcon, Radar, SpellCheck } from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { PageLoader, Spinner } from '@/components/query-state'
import { Segmented } from '@/components/segmented'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import type { LinkCheck } from '@/lib/api-client/types'
import {
  checkableUrls,
  isBroken,
  LINK_FLAG_LABELS,
  SPELLING_LANGUAGE_LABELS,
  SPELLING_LANGUAGES,
  type CopyFinding,
  type Misspelling,
  type QaCheck,
  type QaLink,
  type QaReport,
  type SpellingLanguage,
} from '@/lib/builder'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'

export type QaSection = 'checks' | 'links' | 'images' | 'text'

export interface QaPanelProps {
  /** `qaReport()` of the email as exported. Null until the first one is ready. */
  report: QaReport | null
  /** Save the text version as a file. */
  onDownloadText?: (text: string) => void
  /** Ask the server whether these addresses answer ("Check links"). Without it, the button is not there. */
  onCheckLinks?: (urls: string[]) => void
  /** What it found so far, by address. */
  linkChecks?: Readonly<Record<string, LinkCheck>>
  checkingLinks?: boolean
  linkCheckError?: string
  /** Check the text version's spelling. Without it, the control is not there. */
  onCheckSpelling?: (text: string, language: SpellingLanguage) => Promise<Misspelling[]>
  /** Words the check leaves alone, and how one is added. */
  ignoredWords?: readonly string[]
  onIgnoreWord?: (word: string) => void
  defaultSection?: QaSection
  className?: string
}

const NO_CHECKS: Readonly<Record<string, LinkCheck>> = {}
const NO_WORDS: readonly string[] = []
const ICONS = { ok: CircleCheck, warn: AlertTriangle, error: CircleX }
const LEVEL_WORDS = { ok: 'Passed', warn: 'Check', error: 'Fix' }
const canOpen = (href: string | null): href is string => !!href && /^(?:https?:|mailto:)/i.test(href)

/**
 * QA for an email before it leaves: a short list of checks, every link grouped by where it goes
 * (the quick way to spot a wrong one, and on request whether each answers), the images with their
 * alt text, and the plain-text version with what looks unfinished in it and a spelling check.
 * It reads the exported HTML; nothing here renders it.
 */
export function QaPanel({
  report,
  onDownloadText,
  onCheckLinks,
  linkChecks = NO_CHECKS,
  checkingLinks,
  linkCheckError,
  onCheckSpelling,
  ignoredWords = NO_WORDS,
  onIgnoreWord,
  defaultSection = 'checks',
  className,
}: QaPanelProps) {
  const [section, setSection] = useState<QaSection>(defaultSection)
  if (!report) return <PageLoader label="Checking…" className={cn('h-full', className)} />

  const sections = [
    { value: 'checks', label: 'Checks' },
    { value: 'links', label: `Links ${report.linkCount}` },
    { value: 'images', label: `Images ${report.images.length}` },
    { value: 'text', label: 'Text version' },
  ] as const

  return (
    <div className={cn('flex h-full min-h-0 flex-col bg-background', className)}>
      <div className="flex shrink-0 items-center border-b px-3 py-2">
        <Segmented label="QA section" value={section} onChange={setSection} options={sections} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {section === 'checks' && <Checks checks={report.checks} />}
        {section === 'links' && (
          <Links links={report.links} onCheck={onCheckLinks} checks={linkChecks} checking={checkingLinks} error={linkCheckError} />
        )}
        {section === 'images' && <Images images={report.images} />}
        {section === 'text' && (
          <TextVersion
            text={report.text}
            copy={report.copy}
            onDownload={onDownloadText}
            onCheckSpelling={onCheckSpelling}
            ignoredWords={ignoredWords}
            onIgnoreWord={onIgnoreWord}
          />
        )}
      </div>
    </div>
  )
}

function Checks({ checks }: { checks: QaCheck[] }) {
  return (
    <ul aria-label="Checks" className="divide-y">
      {checks.map((c) => {
        const Icon = ICONS[c.level]
        return (
          <li key={c.id} className="flex gap-3 px-3 py-2.5">
            <Icon className={cn('mt-0.5 size-4 shrink-0', c.level === 'error' ? 'text-destructive' : c.level === 'ok' ? 'text-muted-foreground' : 'text-foreground')} aria-hidden />
            <div className="min-w-0">
              <p className={cn('text-sm', c.level !== 'ok' && 'font-medium')}>
                <span className="sr-only">{LEVEL_WORDS[c.level]}: </span>
                {c.title}
              </p>
              {c.detail && <p className="text-sm text-muted-foreground">{c.detail}</p>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** What the server heard from an address, in a few words. */
function checkLabel(check: LinkCheck): string {
  if (check.error) return check.error
  if (check.status === null) return 'No answer'
  return check.status === 404 ? '404 Not found' : String(check.status)
}

function Links({
  links,
  onCheck,
  checks,
  checking,
  error,
}: {
  links: QaLink[]
  onCheck?: (urls: string[]) => void
  checks: Readonly<Record<string, LinkCheck>>
  checking?: boolean
  error?: string
}) {
  if (!links.length) return <p className="p-4 text-sm text-muted-foreground">This email has no links.</p>
  const urls = checkableUrls(links)
  const dead = urls.filter((u) => checks[u] && !checks[u].ok).length
  const checked = urls.filter((u) => checks[u]).length
  return (
    <>
      {onCheck && (
        <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground" aria-live="polite">
            {error ? (
              <span className="text-destructive">{error}</span>
            ) : checking ? (
              'Asking each address…'
            ) : checked ? (
              dead ? (
                <span className="text-destructive">{plural(dead, 'address', 'addresses')} of {checked} did not answer well.</span>
              ) : (
                `All ${plural(checked, 'address', 'addresses')} answered.`
              )
            ) : (
              `Ask each of the ${plural(urls.length, 'web address', 'web addresses')} whether it answers. Our server makes the requests.`
            )}
          </p>
          <Button variant="outline" size="sm" disabled={checking || urls.length === 0} onClick={() => onCheck(urls)}>
            {checking ? <Spinner className="size-3.5" /> : <Radar />}
            {checked ? 'Check again' : 'Check links'}
          </Button>
        </div>
      )}
      <ul aria-label="Links" className="divide-y">
        {links.map((link) => {
          const check = link.href ? checks[link.href] : undefined
          return (
            <li key={link.href ?? ''} className="flex flex-col gap-1 px-3 py-2.5">
              <div className="flex items-start gap-2">
                <code className={cn('min-w-0 flex-1 font-mono text-xs break-all', (isBroken(link.flags) || (check && !check.ok)) && 'text-destructive')}>
                  {link.href || (link.href === null ? '(no href)' : '(empty)')}
                </code>
                {link.uses.length > 1 && <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">×{link.uses.length}</span>}
                {canOpen(link.href) && (
                  // Opens the address itself in a new tab, with no way back to this page.
                  <Button asChild variant="ghost" size="icon-xs">
                    <a href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${link.href}`} title="Open in a new tab">
                      <ExternalLink />
                    </a>
                  </Button>
                )}
                {link.href && <CopyButton value={link.href} variant="ghost" size="icon-xs" srLabel={`Copy ${link.href}`} />}
              </div>
              {(link.flags.length > 0 || link.variable || check) && (
                <div className="flex flex-wrap items-center gap-1">
                  {check && <Badge variant={check.ok ? 'outline' : 'destructive'}>{checkLabel(check)}</Badge>}
                  {link.flags.map((f) => (
                    <Badge key={f} variant={isBroken([f]) ? 'destructive' : 'outline'}>
                      {LINK_FLAG_LABELS[f]}
                    </Badge>
                  ))}
                  {link.variable && (
                    <Badge variant="secondary" className="font-mono tracking-normal normal-case">
                      var(--{link.variable})
                    </Badge>
                  )}
                  {check?.final_url && (
                    <span className="min-w-0 font-mono text-xs break-all text-muted-foreground">
                      {plural(check.redirects, 'redirect')} to {check.final_url}
                    </span>
                  )}
                </div>
              )}
              <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
                {link.uses.map((u, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    {u.image && <ImageIcon className="size-3.5 shrink-0" aria-label="Image" />}
                    <span className="min-w-0 truncate">{u.text || (u.image ? 'An image without alt text' : 'No text')}</span>
                  </li>
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Images({ images }: { images: QaReport['images'] }) {
  if (!images.length) return <p className="p-4 text-sm text-muted-foreground">This email has no images.</p>
  return (
    <ul aria-label="Images" className="divide-y">
      {images.map((image, i) => (
        <li key={i} className="flex flex-col gap-0.5 px-3 py-2.5">
          <code className="font-mono text-xs break-all">{image.src || '(no src)'}</code>
          <p className="text-sm text-muted-foreground">
            {image.alt?.trim() ? (
              <>Alt: {image.alt}</>
            ) : (
              <span className="text-foreground">No alt text</span>
            )}
            {image.width && ` · ${image.width}px wide`}
          </p>
        </li>
      ))}
    </ul>
  )
}

function TextVersion({
  text,
  copy,
  onDownload,
  onCheckSpelling,
  ignoredWords,
  onIgnoreWord,
}: {
  text: string
  copy: CopyFinding[]
  onDownload?: (text: string) => void
  onCheckSpelling?: QaPanelProps['onCheckSpelling']
  ignoredWords: readonly string[]
  onIgnoreWord?: (word: string) => void
}) {
  const [language, setLanguage] = useState<SpellingLanguage>('en-GB')
  // The result belongs to the text and language it was made for: a change of either drops it.
  const [spelling, setSpelling] = useState<{ of: string; words: Misspelling[] } | 'checking' | 'failed' | null>(null)
  if (!text.trim()) return <p className="p-4 text-sm text-muted-foreground">This email has no text.</p>

  const stamp = `${language}\n${text}`
  const result = typeof spelling === 'object' && spelling?.of === stamp ? spelling.words : null
  const ignored = new Set(ignoredWords.map((w) => w.toLowerCase()))
  const misspelt = result?.filter((m) => !ignored.has(m.word.toLowerCase())) ?? null
  const check = () => {
    if (!onCheckSpelling) return
    setSpelling('checking')
    onCheckSpelling(text, language).then(
      (words) => setSpelling({ of: stamp, words }),
      () => setSpelling('failed'),
    )
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      {copy.length > 0 && (
        <section aria-label="To check in the copy" className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">Placeholder text and doubled words</h3>
          <ul className="flex flex-col gap-0.5 text-sm">
            {copy.map((f, i) => (
              <li key={i} className="flex items-baseline gap-3">
                <span className="w-14 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">Line {f.line}</span>
                <span>
                  <code className="font-mono text-xs">{f.found}</code>{' '}
                  <span className="text-muted-foreground">{f.kind === 'repeat' ? 'is said twice' : 'looks like placeholder text'}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {onCheckSpelling && (
        <section aria-label="Spelling" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              size="sm"
              aria-label="Spelling language"
              className="w-40"
              value={language}
              onChange={(e) => setLanguage(e.target.value as SpellingLanguage)}
              options={SPELLING_LANGUAGES.map((l) => ({ value: l, label: SPELLING_LANGUAGE_LABELS[l] }))}
            />
            <Button variant="outline" size="sm" disabled={spelling === 'checking'} onClick={check}>
              {spelling === 'checking' ? <Spinner className="size-3.5" /> : <SpellCheck />}
              Check spelling
            </Button>
            <p className="min-w-0 flex-1 text-sm text-muted-foreground" aria-live="polite">
              {spelling === 'failed' && <span className="text-destructive">The dictionary could not be loaded. Try again.</span>}
              {misspelt && (misspelt.length ? `${plural(misspelt.length, 'word')} not in the dictionary.` : 'No misspellings found.')}
            </p>
          </div>
          {misspelt && misspelt.length > 0 && (
            <ul aria-label="Misspellings" className="divide-y border">
              {misspelt.map((m) => (
                <li key={m.word} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-sm">
                  <span className="font-medium">{m.word}</span>
                  {m.count > 1 && <span className="font-mono text-xs text-muted-foreground tabular-nums">×{m.count}</span>}
                  <span className="min-w-0 flex-1 text-muted-foreground">{m.suggestions.length ? `Perhaps ${m.suggestions.join(', ')}` : ''}</span>
                  {onIgnoreWord && (
                    <Button variant="ghost" size="xs" onClick={() => onIgnoreWord(m.word)} title="A name or a word of this client: leave it alone from now on">
                      Ignore “{m.word}”
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          For the plain-text part of a send. {plural(text.trimEnd().split('\n').length, 'line')}.
        </p>
        <CopyButton value={text} label="Copy" size="sm" />
        {onDownload && (
          <Button variant="outline" size="sm" onClick={() => onDownload(text)}>
            <Download />
            Download .txt
          </Button>
        )}
      </div>
      <pre tabIndex={0} aria-label="Text version" className="overflow-auto border bg-muted p-3 font-mono text-xs whitespace-pre-wrap">
        {text}
      </pre>
    </div>
  )
}
