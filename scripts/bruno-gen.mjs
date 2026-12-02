#!/usr/bin/env node
// Regenerates the Bruno collection under bruno/api from server/api.json.
//
// Part of the type pipeline:  PHP Resource -> api.json -> (schema.d.ts | bruno/api)
// Run after `php artisan scramble:export`:  npm run bruno:gen
//
// What is regenerated (safe to delete, never hand-edit):  bruno/api/**
// What is written only if missing (hand-edit freely):     bruno/bruno.json,
//   bruno/collection.bru, bruno/environments/*.bru
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openApiToBruno } from '@usebruno/converters'
import { jsonToBruV2 } from '@usebruno/lang'

// The login request (LOGIN_ROUTE), whatever folder and summary Scramble gives it,
// is always written to bruno/api/<LOGIN_FILE>, so `npm run bruno:run` (which runs
// it first to get a token) has a stable path. If you change LOGIN_FILE, change the
// root package.json "bruno:run" script with it.
const LOGIN_ROUTE = 'POST {{baseUrl}}/login'
const LOGIN_FILE = 'Auth/Login.bru'
const LOGIN_NAME = basename(LOGIN_FILE, '.bru')

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const specPath = join(root, 'server/api.json')
const outRoot = join(root, 'bruno')
const apiDir = join(outRoot, 'api')

const spec = JSON.parse(readFileSync(specPath, 'utf8'))
const collection = openApiToBruno(spec)

// ---- static files: written once, then owned by humans -----------------------
const writeIfMissing = (rel, content) => {
  const p = join(outRoot, rel)
  if (existsSync(p)) return
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, content)
  console.log('created', rel)
}

writeIfMissing('bruno.json', JSON.stringify({
  version: '1',
  name: 'Mosso Labs API',
  type: 'collection',
  ignore: ['node_modules', '.git'],
}, null, 2) + '\n')

writeIfMissing('collection.bru', `meta {
  name: Mosso Labs API
}

auth {
  mode: bearer
}

auth:bearer {
  token: {{token}}
}

docs {
  # Mosso Labs API

  Generated from server/api.json by scripts/bruno-gen.mjs. Requests under
  api/ are regenerated on every run -- do not hand-edit them. Put ad-hoc or
  scenario requests in a sibling folder (e.g. scenarios/) instead.

  ## Getting a token
  Run **api/${LOGIN_FILE.replace(/\.bru$/, '')}**. Its post-response script stores
  \`access_token\` into the \`token\` environment variable, and the
  collection-level bearer auth sends it on every other request.

  ## Environments
  - local: php artisan serve on 127.0.0.1:8000, seeded via \`php artisan db:seed\`
    (admin@mossolabs.example / passwordpassword).
  - mossolabs: the same API through Captain Zevo, https://api.mossolabs.localhost.
}
`)

writeIfMissing('environments/local.bru', `vars {
  baseUrl: http://127.0.0.1:8000/api
  email: admin@mossolabs.example
  password: passwordpassword
}
vars:secret [
  token
]
`)

writeIfMissing('environments/mossolabs.bru', `vars {
  baseUrl: https://api.mossolabs.localhost/api
  email: admin@mossolabs.example
  password: passwordpassword
}
vars:secret [
  token
]
`)

// ---- generated requests -------------------------------------------------------
rmSync(apiDir, { recursive: true, force: true })

const safeName = (s) => s
  .split(/[.\n]/)[0]                 // first sentence only
  .replace(/[<>:"/\\|?*]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 70)

// Bruno's own app-side mapping from a collection item to the .bru json shape.
const toBruJson = (item, seq) => {
  const r = item.request
  return {
    meta: { name: safeName(item.name), type: 'http', seq },
    http: {
      method: r.method.toLowerCase(),
      url: r.url,
      auth: r.auth?.mode ?? 'inherit',
      body: r.body?.mode ?? 'none',
    },
    params: r.params ?? [],
    headers: r.headers ?? [],
    auth: r.auth ?? { mode: 'inherit' },
    body: r.body ?? { mode: 'none' },
    script: r.script ?? {},
    vars: r.vars ?? {},
    assertions: r.assertions ?? [],
    tests: r.tests ?? '',
    docs: r.docs ?? '',
  }
}

// Per-request overrides keyed by "METHOD url".
const overrides = {
  [LOGIN_ROUTE]: (j) => {
    j.meta.name = LOGIN_NAME
    j.meta.seq = 0
    j.http.body = 'json'
    j.body = { mode: 'json', json: JSON.stringify({ email: '{{email}}', password: '{{password}}' }, null, 2) }
    j.http.auth = 'none'
    j.auth = { mode: 'none' }
    j.script = {
      res: `if (res.getStatus() === 200) {
  bru.setEnvVar("token", res.getBody().access_token);
}`,
    }
    j.tests = `test("logged in", function () {
  expect(res.getStatus()).to.equal(200);
  expect(res.getBody().access_token).to.be.a("string");
});`
  },
  // Logout revokes the token it is sent with. Give it a throwaway token of its
  // own so the rest of a `bru run` keeps the shared {{token}}.
  'POST {{baseUrl}}/logout': (j) => {
    j.http.auth = 'none'
    j.auth = { mode: 'none' }
    j.script = {
      req: `const login = await bru.sendRequest({
  method: "POST",
  url: bru.getEnvVar("baseUrl") + "/login",
  headers: { Accept: "application/json" },
  data: { email: bru.getEnvVar("email"), password: bru.getEnvVar("password") },
});
req.setHeader("Authorization", "Bearer " + login.data.access_token);`,
    }
  },
  'POST {{baseUrl}}/register': (j) => { j.http.auth = 'none'; j.auth = { mode: 'none' } },
  'POST {{baseUrl}}/forgot-password': (j) => { j.http.auth = 'none'; j.auth = { mode: 'none' } },
  'POST {{baseUrl}}/reset-password': (j) => { j.http.auth = 'none'; j.auth = { mode: 'none' } },
}

let count = 0
let loginWritten = false
const walk = (items, dir) => {
  let seq = 1
  for (const item of items) {
    if (item.type === 'folder') {
      const d = join(dir, safeName(item.name))
      mkdirSync(d, { recursive: true })
      walk(item.items ?? [], d)
      continue
    }
    if (item.type !== 'http-request') continue
    const json = toBruJson(item, seq++)
    const key = `${item.request.method.toUpperCase()} ${item.request.url}`
    overrides[key]?.(json)
    // Default: every request gets a status assertion so `bru run` is a real smoke test.
    if (!json.assertions.length) {
      json.assertions = [{ name: 'res.status', value: json.http.method === 'post' ? 'lt 300' : 'eq 200', enabled: true }]
    }
    // Dedupe filenames within a folder (e.g. GET/PUT on same summary).
    let file = join(dir, `${json.meta.name}.bru`)
    if (key === LOGIN_ROUTE) {
      file = join(apiDir, LOGIN_FILE)
      mkdirSync(dirname(file), { recursive: true })
      loginWritten = true
    } else if (existsSync(file)) file = join(dir, `${json.meta.name} (${json.http.method.toUpperCase()}).bru`)
    writeFileSync(file, jsonToBruV2(json))
    count++
  }
}
// Routes declared as closures in routes/api.php have no controller/summary, so
// the converter leaves them at the top level. Group them under User/.
const loose = collection.items.filter((i) => i.type === 'http-request')
const grouped = collection.items.filter((i) => i.type !== 'http-request')
if (loose.length) grouped.push({ type: 'folder', name: 'User', items: loose })

mkdirSync(apiDir, { recursive: true })
walk(grouped, apiDir)
console.log(`bruno: wrote ${count} requests to bruno/api`)
if (!loginWritten) {
  console.warn(`bruno: WARNING no "${LOGIN_ROUTE}" operation in server/api.json, so bruno/api/${LOGIN_FILE} ` +
    'was not written and `npm run bruno:run` has no login request. Update LOGIN_ROUTE in scripts/bruno-gen.mjs.')
  process.exitCode = 1
}
