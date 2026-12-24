import ReactMarkdown, { type Components, type ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

/** react-markdown passes its syntax-tree node along; it is not a DOM attribute. */
function bare<P extends ExtraProps>(props: P): Omit<P, 'node'> {
  const rest = { ...props }
  delete rest.node
  return rest
}

/**
 * Each element as our tokens style it. No `prose` plugin: the brand's type and square corners,
 * and nothing the guide does not name.
 */
const COMPONENTS: Components = {
  h1: (p) => <h2 className="mt-8 mb-3 font-serif text-3xl first:mt-0" {...bare(p)} />,
  h2: (p) => <h2 className="mt-8 mb-3 font-serif text-2xl first:mt-0" {...bare(p)} />,
  h3: (p) => <h3 className="mt-6 mb-2 text-lg font-semibold first:mt-0" {...bare(p)} />,
  h4: (p) => <h4 className="mt-6 mb-2 font-semibold first:mt-0" {...bare(p)} />,
  h5: (p) => <h5 className="mt-4 mb-2 font-semibold first:mt-0" {...bare(p)} />,
  h6: (p) => <h6 className="mt-4 mb-2 font-semibold text-muted-foreground first:mt-0" {...bare(p)} />,
  p: (p) => <p className="my-3 first:mt-0 last:mb-0" {...bare(p)} />,
  a: (p) => <a className="underline underline-offset-2 hover:text-foreground/70" {...bare(p)} target="_blank" rel="noopener noreferrer" />,
  ul: (p) => <ul className="my-3 list-disc pl-6 [&_ul]:my-1" {...bare(p)} />,
  ol: (p) => <ol className="my-3 list-decimal pl-6 [&_ol]:my-1" {...bare(p)} />,
  li: ({ className, ...p }) => (
    <li className={cn('my-1', className?.includes('task-list-item') && '-ml-6 list-none [&>input]:mr-2 [&>input]:align-middle')} {...bare(p)} />
  ),
  blockquote: (p) => <blockquote className="my-4 border-l-2 pl-4 text-muted-foreground" {...bare(p)} />,
  hr: (p) => <hr className="my-6" {...bare(p)} />,
  code: ({ className, ...p }) => (
    // Inside a <pre> the block's own styles apply; inline code gets a quiet surface.
    <code className={cn('font-mono text-[0.9em]', !className && 'bg-muted px-1 py-0.5 [pre_&]:bg-transparent [pre_&]:p-0')} {...bare(p)} />
  ),
  pre: (p) => <pre className="my-4 overflow-x-auto border bg-muted p-3 text-sm" {...bare(p)} />,
  table: (p) => (
    <div className="my-4 overflow-x-auto">
      <table className="w-full border-collapse text-sm" {...bare(p)} />
    </div>
  ),
  th: (p) => <th className="border px-3 py-1.5 text-left font-semibold" {...bare(p)} />,
  td: (p) => <td className="border px-3 py-1.5 align-top" {...bare(p)} />,
  img: ({ alt, ...p }) => <img alt={alt ?? ''} loading="lazy" referrerPolicy="no-referrer" className="my-4 max-w-full" {...bare(p)} />,
}

export interface MarkdownViewProps {
  /** Markdown as a person wrote it. */
  children: string
  className?: string
}

/**
 * A doc's Markdown, read. GitHub's flavour (tables, task lists, strikethrough, bare links). Raw
 * HTML is never rendered: without a rehype-raw plugin (and none may be added) react-markdown
 * shows it as text. Links that are not http(s), mailto, tel or relative lose their address (its default
 * urlTransform), and open in a new tab.
 */
export function MarkdownView({ children, className }: MarkdownViewProps) {
  return (
    <div className={cn('text-base leading-relaxed break-words', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
