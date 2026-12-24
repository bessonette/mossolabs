import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MarkdownView } from './markdown-view'

const html = (md: string) => renderToStaticMarkup(<MarkdownView>{md}</MarkdownView>)

describe('MarkdownView', () => {
  it('renders GitHub-flavoured Markdown', () => {
    const out = html('## Tone\n\n- [x] Done\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n~~old~~ https://example.com')
    expect(out).toContain('<h2')
    expect(out).toContain('type="checkbox"')
    expect(out).toContain('<table')
    expect(out).toContain('<del>old</del>')
    const link = out.match(/<a [^>]*>/)?.[0] ?? ''
    expect(link).toContain('href="https://example.com"')
    expect(link).toContain('target="_blank"')
    expect(link).toContain('rel="noopener noreferrer"')
  })

  it('shows raw HTML as text and drops a script link', () => {
    const out = html('<script>alert(1)</script>\n\n<img src=x onerror="alert(2)">\n\nHi <b onclick="x()">there</b>\n\n[go](javascript:alert(3))')
    expect(out).not.toMatch(/<(script|img|b)[\s>]/)
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(out).toContain('Hi &lt;b onclick')
    expect(out).not.toContain('javascript:')
  })
})
