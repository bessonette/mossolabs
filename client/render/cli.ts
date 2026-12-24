/**
 * The server-side render: `node render.cjs` reads one JSON request on stdin and writes one
 * JSON answer on stdout. It runs the SAME assembly as the editor (src/lib/mjml), bundled
 * with mjml-browser into server/resources/render/render.cjs by `npm run build:render`.
 * App\Services\EmailRenderer is the only caller.
 *
 *   {"op":"render","mjml":…,"blocks":[{slug,mjml}],"brand":{settings,css},"overlay":…,"subject":…,"preheader":…,"variables":[{name,value}],"assets":[{name,url}],"countdowns":[{slug,url}],"goals":[{slug,url}]}
 *     -> {"html":…,"text":…,"warnings":[{message,line?,variable?}],"issues":[{message,line?,tagName?}]}
 *   {"op":"describe","brand":…,"overlay":…}
 *     -> {"variables":{name:value},"classes":[…]}
 *
 * It reads no files and opens no sockets: user MJML cannot make it do either
 * (mjml-browser has no file access, and mj-include is resolved from the request's blocks).
 */
import { assemble } from '../src/lib/mjml/assemble'
import { compile } from '../src/lib/mjml/compile'
import { htmlToText } from '../src/lib/mjml/html'
import { resolveSettings, toVariables } from '../src/lib/mjml/settings'

declare const process: {
  stdin: AsyncIterable<Uint8Array>
  stdout: { write(s: string): void }
  exitCode: number
}

/** The mj-class names generateHead() defines. Keep in step with assemble.ts. */
const CLASSES = ['h1', 'h2', 'h3', 'muted', 'surface', 'primary']

async function main() {
  const chunks: Uint8Array[] = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const size = chunks.reduce((n, c) => n + c.length, 0)
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const c of chunks) { bytes.set(c, offset); offset += c.length }
  const req = JSON.parse(new TextDecoder().decode(bytes))

  if (req.op === 'describe') {
    return { variables: toVariables(resolveSettings(req.brand?.settings, req.overlay?.settings)), classes: CLASSES }
  }
  if (req.op === 'render') {
    // keepLines: issue lines are then lines of the source the caller sent.
    const assembled = assemble({ ...req, keepLines: true })
    const compiled = await compile(assembled.mjml)
    return { html: compiled.html, text: compiled.html ? htmlToText(compiled.html) : '', warnings: assembled.warnings, issues: compiled.issues }
  }
  throw new Error(`Unknown op: ${String(req.op)}`)
}

main().then(
  (out) => process.stdout.write(JSON.stringify(out)),
  (e) => {
    process.stdout.write(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
    process.exitCode = 1
  },
)
