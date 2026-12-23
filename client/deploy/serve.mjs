// Laravel Cloud start command for the client application: `node deploy/serve.mjs`.
//
// Serves the Vite build in dist/ (made by deploy/build.sh) as a single-page app.
// No dependencies, so nothing but the build has to be installed at runtime.
//
// - Listens on $PORT with NO host: Cloud's probes reach the app over IPv6, and
//   0.0.0.0 / localhost would be unreachable (Cloud's Node.js deploy guide).
// - /assets/* are content-hashed by Vite: cached for a year, immutable. Cloud's edge
//   caches .js/.css/fonts too and purges on every deploy.
// - index.html (and every app route, via the SPA fallback) is `no-cache`, so a new
//   deploy is picked up on the next navigation.
// - A missing file that looks like a file (has an extension) is a 404, never
//   index.html: an old tab asking for a chunk the last deploy removed must fail
//   loudly, not get HTML with a JavaScript MIME type.
// - Dotfiles (dist/.mossolabs-build.json) are never served.
// - SIGTERM: stop accepting, let in-flight requests finish, exit (Cloud deploys and
//   scale-downs send it).
import { createServer } from 'node:http'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const PORT = Number(process.env.PORT) || 3000

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

const build = (() => {
  try {
    return JSON.parse(readFileSync(join(DIST, '.mossolabs-build.json'), 'utf8'))
  } catch {
    return {}
  }
})()
const apiOrigin = (() => {
  try {
    return new URL(build.api_url).origin
  } catch {
    return ''
  }
})()

// Report-only for now: violations show in the browser console without breaking
// anything. img-src allows https: for images served from another host (object
// storage, signed URLs). Tighten img-src and switch to enforcing once production
// has run clean.
//
// The email preview is an <iframe srcdoc=…>, and a srcdoc document inherits this policy.
// Emails load their images from anywhere (img-src https:) and their web fonts as a
// stylesheet <link> (mj-font: Google Fonts and the like) that pulls font files from another
// host: hence style-src https: and font-src https:. The frame runs no script of the email's;
// in the Build view it runs one of ours, the click-to-select bridge, allowed by its hash
// (PICK_SCRIPT_HASH in src/lib/builder/preview-frame.ts; its test keeps the two in step).
const PICK_SCRIPT_HASH = 'sha256-wt8f/68O4zcU+N+gjMNxeHLUIE6AJ4GGQ/V40fM1lG4='
const CSP = [
  "default-src 'self'",
  `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}`,
  "img-src 'self' data: blob: https:",
  "style-src 'self' 'unsafe-inline' https:",
  "font-src 'self' data: https:",
  `script-src 'self' '${PICK_SCRIPT_HASH}'`,
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

// Enforced now, whatever the report-only policy above is doing: the rules that nothing in
// the app needs relaxed. No site may frame the app (clickjacking), and no frame of the app
// may load a page: the preview is a srcdoc document, and a link or a meta refresh in an
// email must not replace it with someone else's (index.html says the same in a <meta>, so
// it holds on any host; frame-ancestors only works as a header).
const ENFORCED_CSP = ["frame-ancestors 'none'", "frame-src 'none'", "object-src 'none'", "base-uri 'self'"].join('; ')

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': ENFORCED_CSP,
  'Content-Security-Policy-Report-Only': CSP,
}

const indexHtml = readFileSync(join(DIST, 'index.html'))
const indexEtag = `"${createHash('sha1').update(indexHtml).digest('base64url')}"`

function sendIndex(req, res) {
  if (req.headers['if-none-match'] === indexEtag) {
    res.writeHead(304, { ...SECURITY_HEADERS, ETag: indexEtag, 'Cache-Control': 'no-cache' })
    return res.end()
  }
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': TYPES['.html'],
    'Content-Length': indexHtml.length,
    'Cache-Control': 'no-cache',
    ETag: indexEtag,
  })
  res.end(req.method === 'HEAD' ? undefined : indexHtml)
}

function notFound(res) {
  res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': TYPES['.txt'], 'Cache-Control': 'no-cache' })
  res.end('Not found\n')
}

/** dist-relative file for a URL path, or null when it escapes dist/ or is hidden. */
function resolveFile(pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (decoded.includes('\0')) return null
  const rel = normalize(decoded).replace(/^([/\\])+/, '')
  if (rel.split(/[/\\]/).some((part) => part.startsWith('.'))) return null
  const file = join(DIST, rel)
  return file.startsWith(DIST) || file + sep === DIST ? file : null
}

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' })
    return res.end()
  }

  const { pathname } = new URL(req.url ?? '/', 'http://localhost')
  if (pathname === '/' || pathname === '/index.html') return sendIndex(req, res)

  const file = resolveFile(pathname)
  if (file === null) return notFound(res)

  let stat = null
  try {
    stat = statSync(file)
  } catch {
    // fall through
  }

  if (stat?.isFile()) {
    const ext = extname(file).toLowerCase()
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600',
    })
    if (req.method === 'HEAD') return res.end()
    return createReadStream(file).pipe(res)
  }

  // Looks like a file but isn't there: 404. Anything else is an app route.
  if (extname(pathname) !== '' || pathname.startsWith('/assets/')) return notFound(res)
  return sendIndex(req, res)
})

server.listen(PORT, () => {
  console.log(`mossolabs client on :${PORT} (api ${apiOrigin || 'unknown'})`)
})

process.on('SIGTERM', () => {
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(1), 25_000).unref()
})
