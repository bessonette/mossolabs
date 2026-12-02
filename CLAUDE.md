# Mosso Labs — Agent Instructions

A Laravel 13 JSON API (`server/`) and a separate React SPA (`client/`), joined by one generated contract:
PHP Resources → OpenAPI (`server/api.json`) → TypeScript types + a Bruno collection.

## Project Structure

```
mossolabs/
├── server/          Laravel 13 API (PHP 8.4). JSON only.
│   ├── app/Http/Controllers/Api/   thin controllers, one docblocked method per route
│   ├── app/Http/Requests/          Form Requests (validation)
│   ├── app/Http/Resources/         API Resources = the response contract (@scramble-return)
│   ├── app/Policies/  app/Enums/  app/Services/  app/Models/
│   ├── routes/api.php
│   ├── api.json                    GENERATED OpenAPI spec (never hand-edit; committed)
│   └── AGENTS.md                   Laravel Boost guidelines (generated)
├── client/          React + TypeScript SPA (Vite)
│   └── src/
│       ├── lib/api.ts              apiFetch<T>, ApiError, token helpers
│       ├── lib/api-client/
│       │   ├── schema.d.ts         GENERATED from api.json (never hand-edit)
│       │   └── types.ts            short aliases over schema.d.ts (edit when adding resources)
│       ├── lib/mjml/               assemble() + compile(): blocks, styles, variables → MJML → HTML
│       ├── hooks/                  React Query hooks, one file per resource
│       ├── routes/                 TanStack Router file routes
│       └── components/             shared UI (ui/ = shadcn primitives); every component has a story
├── e2e/             Playwright tests + the screenshot helper
├── bruno/           API collection — bruno/api/** is GENERATED from api.json
├── scripts/         stack.sh, shot.sh, e2e-serve.sh, bruno-gen.mjs, init.sh
├── .devcontainer/   run by Captain Zevo (see its README)
├── .claude/skills/  Laravel Boost skills (committed)
├── .mcp.json        laravel-boost + playwright MCP servers
└── package.json     repo-root DEV TOOLING ONLY — app deps live in server/ and client/
```

## Type Safety Pipeline — ALWAYS Follow This

When you add or change an endpoint, go through this path in order:

```
PHP Resource → api.json → schema.d.ts → types.ts → hooks → routes
                       └→ bruno/api/**
```

### 1. Define the response shape in a Resource

Every response goes through an API Resource. Scramble reads the **`@scramble-return array{...}`** docblock on
`toArray()` to build the OpenAPI schema.

- The tag MUST be `@scramble-return`, not `@return`: Scramble prefers its own inferred type over a plain `@return`
  whenever the two loosely agree, so array shapes get silently dropped.
- `?string` for nullable scalars, `array<array{...}>` for arrays of objects, `array{...}|null` for nullable objects,
  `list<string>` / `list<int>` for scalar arrays. Backed enums (`App\Enums\*`) become named `$ref` schemas.
- Resources that don't wrap a model (`MessageResource`, `StaffOverviewResource`) trigger a harmless
  "cannot infer the resource model" warning.

```php
/**
 * @scramble-return array{
 *   id: int,
 *   name: string,
 *   email: ?string,
 *   role: AgencyRole,
 *   created_by: array{id: int, name: string}|null,
 *   member_ids: list<int>,
 *   created_at: string,
 * }
 */
public function toArray(Request $request): array { ... }
```

### 2. Return it from a controller method

Every route is a controller method with a docblock — never a closure in `routes/api.php` (closures get no
OpenAPI summary, so the Bruno request gets no name). Validate in a Form Request, authorize in a Policy, eager-load
what the Resource reads:

```php
public function store(StoreWorkspaceRequest $request, Agency $agency)
{
    Gate::authorize('create', [Workspace::class, $agency]);
    $workspace = $agency->workspaces()->create($request->validated());
    return (new WorkspaceResource($workspace->load('users')))->response()->setStatusCode(201);
}
```

### 3. Regenerate

```bash
cd server
php artisan scramble:clear && php artisan scramble:export   # api.json (clear first: Scramble caches)
npm run apigen                                               # → client/src/lib/api-client/schema.d.ts
cd .. && npm run bruno:gen                                   # → bruno/api/**
```

`apigen` is `npx openapi-typescript@latest ./api.json -o ../client/src/lib/api-client/schema.d.ts` (no Java needed).
Commit the three generated outputs: their diff is the contract change.

### 4. Alias it in `types.ts`

```typescript
type S = components['schemas']
export type Workspace = S['WorkspaceResource']
export type AgencyRole = S['AgencyRole']
```

Plain aliases. Override a field (`Omit<…> & {…}`) only after verifying it is wrong in `schema.d.ts` — and then
prefer fixing the PHP docblock.

### 5. Use it in a hook

```typescript
// client/src/hooks/useWorkspaces.ts
import type { Workspace } from '@/lib/api-client/types'
export type { Workspace }

export const useWorkspaces = (agency: string) =>
  useQuery({ queryKey: ['agencies', agency, 'workspaces', 'list'], queryFn: () => apiFetch<Workspace[]>(`/agencies/${agency}/workspaces`) })
```

Routes import types from the hook file. Everything an agency owns is keyed under it (`['agencies', slug, …]`), so
after a mutation you invalidate that prefix. One exception, in `useDeleteWorkspace`: don't remove or refetch the
query of the record you just deleted while its page is still mounted (it 404s and unmounts the caller before it
navigates away).

**Never** define an API response type inline in a hook, route or component. **Never** hand-edit `api.json`,
`schema.d.ts` or `bruno/api/**`.

## Server conventions

- **Auth:** Sanctum bearer tokens (the SPA is on another origin, so no cookies). `POST /login` →
  `{access_token, token_type, user}`; the client stores the token in localStorage `auth_token`. Every token carries
  its own `expires_at` (`sanctum.expiration` is null): a login token (`User::issueSessionToken()`, ability `*`)
  lasts `SANCTUM_EXPIRATION_MINUTES` (30 days); `sanctum:prune-expired` runs daily.
- **API tokens** (`/user/tokens`, `ApiTokenController`) are for agents: abilities `mcp` + `agency:{id}`
  (`McpContext::abilitiesFor`), 30/90/365 days, secret shown once. The `app-token` middleware on every
  authenticated API group refuses them (403), so add it to any new `auth:sanctum` group; the `mcp-token`
  middleware on `/mcp` refuses everything else.
- **MCP server** (`laravel/mcp`; `routes/ai.php` → `POST /mcp`, `App\Mcp\Servers\MossoServer`, tools in
  `App\Mcp\Tools`). Rules for a tool:
  - Extend `BuilderTool` and get the agency, workspace and overlay from `McpContext`, never from a model lookup
    by id: the agency comes from the token, the workspace through that agency and `WorkspacePolicy::build`.
    A workspace the user cannot open is the same error as one that does not exist.
  - Return data from `respond()`; say in the description what the tool does and when. Mark read-only tools
    `#[IsReadOnly]`. Writes save even when the render reports problems, and return them (`ok`, `issues`,
    `warnings`) so the agent can fix and save again.
  - The agent can read brand, blocks, images and templates, write blocks and templates, and upload images
    (multipart `POST /mcp/workspaces/{slug}/images`, same token; `list-images` explains it). It cannot change styles,
    members or the agency; widen that deliberately, with a boundary test in `tests/Feature/Mcp`.
  - Test with `MossoServer::actingAs($user->withAccessToken($token))->tool(...)` (see `McpServerTest`).
- **Server render:** `App\Services\EmailRenderer` pipes JSON to `node resources/render/render.cjs`, a committed
  bundle of `client/src/lib/mjml` + `mjml-browser`, built by `npm run build:render` in `client/` (CI fails when it
  is stale). So the server renders exactly what the editor previews. One process per render (~300 ms), no file or
  network access from MJML. PHP still never parses or evaluates MJML itself. Needs `node` at runtime
  (`NODE_BINARY`).
- **CORS** is locked to `CORS_ALLOWED_ORIGINS` (defaults: `FRONTEND_URL`, the local Vite origins, the Zevo hostname).
  Never `*`.
- **Tenancy:** an `Agency` is the tenant (and, later, the billable account). Users belong to it through a
  `Membership` (`agency_user`) whose `role` is an `App\Enums\AgencyRole`: `owner`, `admin` (both "managers") or
  `member`. A user can be in several agencies with a different role in each; nothing about roles lives on the user.
  A `Workspace` is a client workspace inside an agency: managers see all of them, a `member` only those they are
  assigned to (`user_workspace`). Rules for anything an agency owns:
  - Route it under `Route::prefix('agencies/{agency}')->scopeBindings()` and reach it through the agency
    (`$agency->workspaces()`), never by a bare id. Agencies and workspaces bind by `slug`, which never changes.
  - Authorize in a Policy against the user's role in THAT agency (`$agency->roleOf($user)?->canManage()`).
    A non-member gets `Response::denyAsNotFound()` (404, so slugs can't be probed); a member without the right
    gets 403. `WorkspaceController` + `WorkspacePolicy` are the worked example.
  - Test the boundary both ways: another agency's user, and this agency's slug with another agency's child.
- **Email builder:** a workspace owns `Template`s, `Block`s and `Style`s (`BelongsToWorkspace` trait; routes
  `agencies/{agency}/workspaces/{workspace}/{templates|blocks|styles}/{id}`, all authorized with
  `Gate::authorize('build', $workspace)`: whoever can open a workspace builds in it).
  - **PHP stores MJML and never parses, evaluates or interpolates it.** No Blade, no `eval`, no template engine
    over user content, ever. Assembly and compiling are `client/src/lib/mjml` (see Client conventions); the server
    renders only by running that same code in Node (`EmailRenderer`, below).
  - A `Block` is included by its `slug` (`<mj-include path="footer" />`); the slug is unique per workspace and
    fixed (`prohibited` on update).
  - A `Style` is `settings` (JSON, set keys only: `Style::compact`) + `css`. Each workspace has exactly one base
    style, its brand (`$workspace->brand()`, made on first use, never deletable); the rest are overlays, and a
    template wears at most one (`templates.style_id`, an overlay of the same workspace, null on delete).
    Setting values are validated to characters that cannot close an attribute or a CSS rule (`StyleRules`).
  - The activity log records create, rename and delete of these, never content saves.
  - **Images (`Asset`) are hosted for building, not for sending.** MJML refers to one by name (`asset:hero.png`),
    never by URL. Two files are kept on the private `ASSETS_DISK`: the clean original, served only through a
    signed link that lasts an hour (`cleanUrl()`, used by the editor), and a copy with a "preview" band across
    the bottom (`ImageBander`), served at a lasting public URL (`publicUrl()`, `/api/i/{public_id}/{name}`).
    **Anything that leaves the app gets the banded URL** (`EmailRenderer`, agents); never hand out a clean URL
    that lasts. Exports resolve `asset:` to `workspaces.image_base_url`, the client's own host. Uploads go through
    `AssetStore` (naming, replace, 2 MB a file, 50 MB a workspace); raster types only, never SVG.
- **Billing** (`app/Billing`, `config/billing.php`, Laravel Cashier; the `Agency` is the Stripe customer, one
  subscription with one item per product):
  - **Ask `$agency->entitlements()`, never Cashier or a grant directly.** It resolves, in order: a staff grant with
    a plan (`comped`), a Stripe subscription (`active` / `past_due`, plan found by price id), the 14-day trial on
    Studio limits (`trial`, set by `Agency::found()`), else `lapsed`. A grant's `limits` only raise limits.
  - **Lapsed is read-only, not locked:** the `writable` middleware on the `agencies/{agency}` group answers 402
    `{message, code: read_only}` to members for anything but GET and DELETE (billing routes exempt; non-members
    still get the policy's 404). Open, export and delete always work. MCP writes call `McpContext::ensureWritable()`.
  - **Limits** (`workspaces`, `members`; null = unlimited): call `ensureRoom($key, $used)` where the thing is
    created (402 `limit_reached`). A new limit is a key in every plan's `limits` plus that one call.
  - Plans and prices live in `config/billing.php`; Stripe price ids come from `STRIPE_PRICE_{PLAN}_{MONTH|YEAR}`.
    Scale has no price: staff grant it. Checkout refuses a plan smaller than what the agency already has.
  - We hold no card data: `BillingController` (owners only, `AgencyPolicy::manageBilling`) returns URLs for Stripe
    Checkout and the portal through `BillingGateway`; Cashier's webhook (`POST /stripe/webhook`) writes the result.
    Tests bind a fake gateway and insert subscription rows (`FakesBilling`); never call Stripe in a test.
  - Staff grants (`/staff/agencies/{agency}/grants`): a plan and/or raised limits, a required note, an optional end.
    A new grant replaces the current one. This is comping, custom deals and trial extensions.
  - **Metered tools are not built.** When the first run-time tool arrives (countdowns, sending): allowance plus
    overage billed in arrears, never cut off mid-campaign, and not available on a trial.
- **Sign-up** is built self-serve and switched off: `REGISTRATION_OPEN=false` (`config('app.registration_open')`).
  While it is off, `POST /register` needs an `invite_token`. Invites are links (the app sends no email; copy the
  `url`), of two kinds, told apart by `invites.agency_id`:
  - staff invite (`POST /staff/invites`, no agency): the person founds a NEW agency (`agency_name`) as its owner.
  - agency invite (`POST /agencies/{agency}/invites`, role admin|member): the person joins that agency.
  A guest uses either with `POST /register`; someone with an account uses `POST /invites/{token}/accept`. Both run
  in one transaction holding the invite's row lock.
- **Staff** is the global `users.is_staff` flag (not fillable; on every user payload), separate from agency roles:
  being staff opens no agency's data, only the `/staff` routes (counts, users, agencies, staff invites).
  `Route::prefix('staff')->middleware(['auth:sanctum', 'staff'])`. `php artisan user:staff {email} [--create
  [--name=]] [--revoke]` grants/revokes non-interactively (the last staff user can't be revoked). Use
  `App\Services\StaffAccess` for grants so the API and the command log the same way.
- **Activity log:** models with `LogsActivity` record create/update/delete automatically. Call `activity()->log()`
  by hand only for events that aren't a plain model change (staff grant/revoke, invite create/revoke, member role
  change / removal, workspace assignment) — otherwise the change is logged twice. Log agency events
  `performedOn($agency)`; `GET /agencies/{agency}/activity` shows the pattern for exposing them.
- **Enums** for every closed set (invite status, agency role) — backed by string columns, never DB enums (Postgres can't `->change()` them).
- **List endpoints** return a plain array; `?per_page=N` (max 100) returns Laravel's paginator envelope instead.
  Filters are query params (`q`), `q` via `whereLike` (case-insensitive on both databases).
- **Password reset** link = `FRONTEND_URL/reset-password?token&email` (`ResetPasswordNotification`).
  `POST /forgot-password` always answers the same neutral message and sends in `defer()`.
- **Queue:** `QUEUE_CONNECTION=database` locally (`npm start` runs a worker), `sync` in e2e.
- `php artisan serve --no-reload` is required for `PHP_CLI_SERVER_WORKERS` to take effect; restart after `.env` edits.

### Laravel Boost

`laravel/boost` (dev) gives Claude an MCP server (`.mcp.json` → `php server/artisan boost:mcp`): routes, config, DB
schema, read-only queries, logs, last error, and version-matched docs search. Prefer `search-docs` over guessing
framework APIs and `database-schema` over reading migrations. Guidelines live in `server/AGENTS.md`, skills in
`.claude/skills/` (activate the matching one when working in its area). Refresh both with
`cd server && php artisan boost:update` — `server/boost.json` + `server/config/boost.php` point it at the repo root.
The Tailwind skill is pinned in `server/.ai/skills/` (Boost only auto-installs it when Tailwind is in `server/`).

### Testing

- PHPUnit Feature tests grouped by area: `server/tests/Feature/{Auth,Agencies,Workspaces,Builder,Billing,Staff,Invites}/`; shared
  helpers in `tests/Concerns/` (`CreatesUsers`: `agency()`, `ownerOf()`, `adminOf()`, `memberOf()`, `workspaceIn()`;
  `AssertsJsonKeys`). Every endpoint gets tests for its happy path, its
  validation, and its authorization boundary.
- Run on **both** databases before merging SQL or migration changes (CI runs both):
  ```bash
  cd server && composer test                                                         # SQLite in memory
  DB_HOST=127.0.0.1 DB_USERNAME=postgres DB_PASSWORD=postgres composer test:pgsql    # Postgres (mossolabs_test)
  ```
  Postgres differs where SQLite is lenient: `like` is case-sensitive (use `whereLike`), DESC sorts NULLs first (add
  `NULLS LAST`), no `GROUP BY NULL`, foreign keys need the referenced table first, `->change()` can't alter an enum.
- `vendor/bin/pint` before committing PHP.

## Client conventions

- **Stack:** Vite, React, TypeScript, TanStack Router (file routes; `routeTree.gen.ts` is generated and
  gitignored — hence `vite build && tsc -b`), TanStack Query, TanStack Form + zod, Tailwind 4, shadcn restyled to the brand
  (light + dark via `.dark`), lucide-react.
- **API calls** only through `apiFetch<T>()` (`lib/api.ts`): base URL from `VITE_API_URL` (includes `/api`), bearer
  header, JSON or FormData, throws `ApiError` (`status`, `message`, `errors`, `fieldError(name)`). A 401 clears the
  token and goes to `/login?next=…`. `queryString(params)` builds filters; `subscribeAuthToken` lets the shell
  re-render on login/logout. Auth state: `useUser`, `useIsLoggedIn`, `useIsStaff` (`hooks/useAuth.ts`).
- **Agency pages** live under `/a/$agency` (layout `routes/a.$agency.tsx`: loads the agency, shows `AgencyHeader`
  with the sub-nav) and workspaces under `/a/$agency/w/$workspace`. `/agencies` is the signed-in home: it goes
  straight into the agency when you have one. Manager-only pages use `requireManager`; the API is still what
  enforces it, so show its 403/422 messages instead of re-implementing the role rules in the client.
- **MJML assembly (`lib/mjml`)** is the single implementation of what turns source into an email, pure TypeScript
  with no DOM or React (so a Node render can reuse it; it has unit tests: `npm test` in `client/`):
  `assemble()` wraps a fragment, expands `mj-include` (nested, cycle-safe), puts the brand style then the overlay
  at the start of `<mj-head>` (the email's own head wins), adds subject/preheader, resolves `var(--name)`
  (email clients have no custom properties) and replaces `asset:name` with the URLs the caller passes (clean in
  the editor, the client's host or the banded public URL in an export). `keepLines: true` keeps inserted content on one line so MJML's error
  lines are the editor's lines; exports use `false`. `compile()` lazy-loads `mjml-browser`.
  **Compiled HTML is untrusted:** show it only in `<iframe sandbox="">` (no `allow-scripts`, no
  `allow-same-origin`), never with `dangerouslySetInnerHTML`.
- **Visual builder** (the Build view beside Code in the template and block editors): the MJML source text is the
  one document, and Build is another way to edit that text. Every visual action is a targeted splice made by
  `lib/mjml/tree.ts` (`setAttribute`, `setContent`, `insertNode`, `moveNode`, …). **Never regenerate MJML from the
  tree**: a developer's formatting, comments and ESP conditionals must survive byte for byte
  (`e2e/visual-builder.spec.ts` checks it). What the parser does not know is an opaque row that can be moved and
  deleted. `lib/mjml/catalog.ts` is the list of elements offered, where each may go and which attributes get a
  control (its test compiles every snippet and field against MJML); placement, moves, history and the preview
  highlight are pure functions in `lib/builder/`. The selection shows in the preview through a preview-only
  `css-class` plus one outline rule, because the iframe stays `sandbox=""`.
- **Guards:** `beforeLoad: requireAuth | requireGuest | requireStaff` (`lib/route-guards.ts`). After login, follow
  `?next=` with `consumeNextParam()`. The router context carries `queryClient` for `ensureQueryData` in loaders.
- **Shared pieces — reuse, don't re-style:**
  - `PageContainer` (`width`: `full` lists, `wide` detail, `narrow` settings, `form` create/edit) wraps every route;
    `PageHeader` is the page's one h1 (description, actions).
  - `PageLoader`, `ErrorAlert` (lists a 422's field errors), `EmptyState` from `@/components/query-state`.
  - `AuthShell` / `AuthCard` for centred single-task pages (login, sign-up, reset).
  - `AppShell` (top bar, `NAV` in `__root.tsx`, account menu slot, theme toggle) and `SiteFooter`.
  - `StatusBadge` (`kind="role|invite"`; `role` is an agency role) — labels and badge variants live in `lib/constants/index.ts`; never
    redeclare a status/label map in a route.
  - `fmtNum`, `fmtDate`, `fmtRelative`, `plural` from `@/lib/format`.
  - Selects: `NativeSelect` (`components/ui/native-select`) with `toOptions(VALUES, LABELS)`.
- **State in the URL:** list filters (`q`) live in validated search params (`validateSearch` with zod),
  so every view is linkable; update them with `navigate({ search, replace: true })`.
- **Forms:** TanStack Form's composition API — `useAppForm` (`lib/form.ts`, field components from
  `components/form-fields`) with a zod schema and `revalidateLogic`; show server validation with
  `ApiError.fieldError()`. `NameForm` is the worked example. Toasts (sonner) after mutations; `ConfirmDialog`
  before anything destructive.
- `NativeSelect`'s `className` sizes its wrapper (so the chevron stays inside); `toOptions(VALUES, LABELS)` builds
  its options.
- **Theme:** light/dark, stored in localStorage `theme`; `index.html` applies it before mount (keep in sync with
  `lib/theme.ts`).
- **Brand** (source: `design-system/`, the Mosso Labs brand guide; tokens and the rules in `src/index.css`):
  - Colours are the five named ones plus white, flat. Use the tokens (`bg-background`, `text-muted-foreground`,
    `border`), never a hex in a component. Values marked "derived" in `index.css` (hover surface, all of dark)
    are ours, not the guide's.
  - **Rosso is scarce:** `<Button variant="brand">` at most once per screen, for its primary action. Ordinary
    buttons are `default` (ink). Errors use `destructive`.
  - Fonts are self-hosted (`@fontsource*`; the CSP has `font-src 'self'`): `font-serif` for headlines
    (`PageHeader` does it), `font-sans` inside tools, `font-mono` for code, MJML and small uppercase labels.
    Serif italic only for the wordmark and tempo words (`<em>più mosso</em>`), never for emphasis.
  - Square corners, no small shadows (both set in `@theme`). `Logo` / `LogoSymbol` (`components/logo.tsx`)
    are the only way to draw the logo; in text write "Mosso Labs".
  - Voice: brisk, precise, unfussy. Sentence case. Lead with the verb ("Export MJML"), give the number
    ("The image is 2.4 MB. Keep it under 1 MB."), no exclamation marks, no jokes in errors.
- **Every component in `client/src/components/**` gets a `*.stories.tsx` next to it.** Keep components
  prop-driven (data + callbacks) so stories need no network; fixtures in `src/lib/fixtures/`. Storybook
  (`npm run storybook`) wraps every story in a memory router, a fresh QueryClient and the theme toolbar; the a11y
  addon fails a story on violations.

## Seeing the UI (Playwright)

```bash
npm run shot -- /a/northwind-studio          # -> e2e/screenshots/a-northwind-studio.png (then Read it)
SHOT_USER=staff npm run shot -- /staff       # staff | owner | admin (default) | member | none (logged out)
SHOT_FULL=1 npm run shot -- /agencies        # full page instead of the 1280x800 viewport
SHOT_THEME=dark npm run shot -- /agencies    # dark theme (don't click the toggle: the shot catches the transition)
SHOT_CLICK=Delete SHOT_NAME=delete npm run shot -- /a/northwind-studio/w/aurora-coffee   # click a tab/button first; SHOT_NAME suffixes the file
npm run e2e:serve                            # keep a seeded e2e stack up, then…
npm run shot:live -- /agencies               # …screenshot against it: no reseed, no lock, ~3s, parallel-safe
```

E2E (`npm run e2e`, `npm run e2e:ui`) runs against **its own** stack: SQLite file `server/database/e2e.sqlite`
(reseeded every run, `migrate:fresh --seed`), its own image folder (`ASSETS_PREFIX=e2e-assets`), API on 8010 and Vite on 5174 (override with `E2E_API_PORT` /
`E2E_CLIENT_PORT` when those are taken), its own Vite dep cache. Your dev servers and database are never touched. A
lock directory serialises runs so two reseeds never collide. Fixtures (`e2e/fixtures.ts`): `USERS`, `apiLogin()`,
`injectToken()`, `authedPage` (admin), `loginAs(user)`, `uid()`, and `createUser()` (a fresh user through a staff
invite + register — tests that change a user use one, never the seeded users). Log in through the API except in
tests of the form itself. The e2e stack sets `VITE_DEVTOOLS=off`, so screenshots have no devtools buttons.
The Playwright MCP server (`.mcp.json`) drives a headless browser live.

Seeded users (password `passwordpassword`): `staff@mossolabs.example` (staff, in no agency) and, in the agency
Northwind Studio (`northwind-studio`), `owner@`, `admin@` and `member@mossolabs.example`. Its workspaces are Aurora
Coffee, Fjord Outdoor and Lumen Bank; the member is assigned to Aurora Coffee only. Aurora Coffee has a brand
style, a Holiday overlay, blocks `wordmark`, `header` (includes `wordmark`) and `footer`, an image `hero.jpg`, and two templates
("December offer" wears Holiday).

## Running the app

```bash
npm start                 # api :8000 + queue worker + web :5173
npm start -- storybook    # one service: api | queue | web | storybook (:6006)
npm stop | npm restart | npm run status | npm run logs [-- api]
```

`scripts/stack.sh` runs each service in its own process group (pids + logs in `.stack/`), binds `0.0.0.0` so
Captain Zevo's Traefik reaches it, and refuses to start a service whose port is taken. Under Zevo the app is
https://mossolabs.localhost, the API https://api.mossolabs.localhost, Storybook https://storybook.mossolabs.localhost.

API docs (Scramble) at `/docs/api` locally. Bruno: open `bruno/` in Bruno, run **api/Auth/Login** (stores
`{{token}}`), or `npm run bruno:run` to smoke-test the whole collection. Scenario requests go in `bruno/scenarios/`,
never in the generated `bruno/api/`.

## Deploying (Laravel Cloud)

Two Cloud applications from `main`:

| | API | Client |
|---|---|---|
| Root / runtime | `server/`, PHP 8.4 | `client/`, Node 22 (`engines`) |
| Build | `composer install --no-dev …` + `php artisan optimize` | `bash deploy/build.sh` (needs `VITE_API_URL=https://<api host>/api`) |
| Run | deploy command `php artisan migrate --force` | start command `node deploy/serve.mjs` |
| Resources | Postgres, queue | none |

- `deploy/build.sh` refuses a missing, non-https or localhost `VITE_API_URL` (a default would ship a build calling
  the wrong API) and installs dev deps despite Cloud's `NODE_ENV=production`.
- `deploy/serve.mjs` is a dependency-free SPA server: listens on `$PORT` without a host (Cloud probes over IPv6),
  immutable `/assets`, `no-cache` `index.html`, 404 (never HTML) for a missing chunk, CSP `connect-src` from the
  build, graceful SIGTERM.
- Config is cached at build: a new variable or attached resource needs a redeploy. Builds start from a fresh clone
  (gitignored files don't exist). Set `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, `APP_URL` on the API.
- A push that touches both apps deploys them independently: keep API changes backward compatible for one client
  deploy.
- Bootstrap the first staff user: `cloud command:run <env-id> --cmd="php artisan user:staff you@example.com --create
  --name='Your Name'" -n` (note the printed password), then create invites at `/staff/invites`.
  The `deploying-to-cloud` skill covers the `cloud` CLI (`server/vendor/bin/cloud`).

## Product rules

Mosso Labs makes tools for developers in marketing agencies. The first is an email builder: the developer writes
MJML and sees the rendered email beside it; the platform adds styling tools, reusable blocks and whatever else
makes a good email quicker to build. MJML stays the source of truth.

- **Tenant isolation is the first invariant.** Every row an agency owns is reached through that agency and its
  policy; a request never trusts an id from another agency. See "Tenancy" under Server conventions, and guard each
  new resource with a cross-agency test (`WorkspaceVisibilityTest` is the pattern).
- **An agency always has an owner.** `AgencyMemberController` refuses to demote or remove the last one, under a
  lock on the agency's memberships. Only an owner changes who the owners are.
- **Staff see accounts, not content.** The staff portal lists agencies, owners and sizes; it never reads a
  workspace. Billing actions (granting a plan or limits) live there.
- **Styling model:** one brand style per workspace (settings that generate the defaults, plus CSS) and optional
  overlays for a series (a holiday design). An overlay holds only what it changes.
- **Planned, not built:** block parameters; merge-tag preview data; editing text in the preview itself; template version history; test
  sends and thumbnails (the server render is there for them); unbanded image hosting as a paid add-on; OAuth for the MCP server
  (Passport), so an agent connects without a pasted token; MCP tools for styles;
  metered usage and overage billing (with the first run-time tool: countdown clocks, ESP sending). `legacy-platform/` (gitignored) is the previous prototype: take
  ideas from it, not code. It evaluates user MJML as Blade (remote code execution) and never enforces tenancy.

<!-- Add rules as they appear: invariants, which service owns which write, what each feature's tests guard.
     Long design notes go in docs/ with a link here. -->
