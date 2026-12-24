/**
 * The pop-up render: `node popup.cjs` reads one JSON request on stdin and writes one JSON answer
 * on stdout. Bundled from src/lib/popups (the same components the editor draws) into
 * server/resources/render/popup.cjs by `npm run build:render`. App\\Services\\PopupRenderer is
 * the only caller.
 *
 *   {"doc":{root,content},"kind":"modal"} -> {"html":…,"css":…,"form":{…}|null,"problems":[…]}
 *
 * It reads no files and opens no sockets.
 */
import { renderPopup } from '../src/lib/popups/render'

declare const process: {
  stdin: AsyncIterable<Uint8Array>
  stdout: { write(s: string): void }
  exitCode: number
}

async function main() {
  const chunks: Uint8Array[] = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let offset = 0
  for (const c of chunks) {
    bytes.set(c, offset)
    offset += c.length
  }
  const req = JSON.parse(new TextDecoder().decode(bytes))
  return renderPopup(req.doc, req.kind)
}

main().then(
  (out) => process.stdout.write(JSON.stringify(out)),
  (e) => {
    process.stdout.write(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
    process.exitCode = 1
  },
)
