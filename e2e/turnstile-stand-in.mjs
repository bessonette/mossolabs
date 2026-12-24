// A stand-in for Cloudflare Turnstile's siteverify, so the e2e API never calls Cloudflare
// (TURNSTILE_URL points here; started by playwright.config.ts and scripts/e2e-serve.sh).
//   secret "bad-secret"      -> Cloudflare does not know the secret (a 400, as Cloudflare answers it)
//   response "pass…"         -> a good token
//   any other response       -> a bad token (the settings page's key check sends one)
import { createServer } from 'node:http'

const port = Number(process.env.E2E_TURNSTILE_PORT) || 8012

createServer((req, res) => {
  let body = ''
  req.on('data', (chunk) => (body += chunk))
  req.on('end', () => {
    const form = new URLSearchParams(body)
    const answer =
      req.method === 'GET'
        ? { ok: true }
        : form.get('secret') === 'bad-secret'
          ? { success: false, 'error-codes': ['invalid-input-secret'] }
          : form.get('response')?.startsWith('pass')
            ? { success: true, hostname: 'example.com', 'error-codes': [] }
            : { success: false, 'error-codes': ['invalid-input-response'] }
    res.writeHead(answer['error-codes']?.includes('invalid-input-secret') ? 400 : 200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(answer))
  })
}).listen(port, '127.0.0.1')
