/**
 * A client's uploaded font as WOFF2 for websites: `node woff2.cjs` reads a TTF or OTF file on
 * stdin and writes the WOFF2 file on stdout (about a third of the size; Brotli at its best, so a
 * large font takes seconds). Google's woff2 encoder, compiled to WebAssembly (wawoff2, MIT),
 * bundled into server/resources/render/woff2.cjs by `npm run build:render`.
 * App\Services\Fonts\WebFont is the only caller. It reads no files and opens no sockets.
 *
 * A failure exits 1 with the reason on stderr.
 */
// @ts-expect-error wawoff2 ships no types: (bytes) => Promise<Uint8Array>
import compress from 'wawoff2/compress'

declare const process: {
  stdin: AsyncIterable<Uint8Array>
  stdout: { write(b: Uint8Array): void }
  stderr: { write(s: string): void }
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
  const out: Uint8Array = await compress(bytes)
  process.stdout.write(out)
}

main().catch((e: unknown) => {
  process.stderr.write(e instanceof Error ? e.message : String(e))
  process.exitCode = 1
})
