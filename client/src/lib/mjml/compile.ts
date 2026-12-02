export type CompileIssue = { message: string; line?: number; tagName?: string }
export type CompileResult = { html: string; issues: CompileIssue[] }

/**
 * Compile assembled MJML to HTML in the browser. mjml-browser is large, so it is loaded on
 * first use. It never reads files (mj-include is resolved before, by assemble()).
 * The HTML is untrusted: show it only in a sandboxed iframe.
 */
export async function compile(mjml: string): Promise<CompileResult> {
  const { default: mjml2html } = await import('mjml-browser')
  try {
    const out = await mjml2html(mjml, { validationLevel: 'soft' })
    return {
      html: out.html,
      issues: (out.errors ?? []).map((e) => ({ message: e.message, line: e.line, tagName: e.tagName })),
    }
  } catch (e) {
    return { html: '', issues: [{ message: e instanceof Error ? e.message : 'The MJML could not be compiled.' }] }
  }
}
