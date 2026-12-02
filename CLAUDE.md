# Acme — Agent Instructions

A Laravel 13 JSON API (`server/`) and a separate React SPA (`client/`), joined by one generated contract:
PHP Resources → OpenAPI (`server/api.json`) → TypeScript types + a Bruno collection.

## Project Structure

```
acme/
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
  `list<string>` for string arrays. Backed enums (`App\Enums\*`) become named `$ref` schemas.
- Resources that don't wrap a model (`MessageResource`, `StaffOverviewResource`) trigger a harmless
  "cannot infer the resource model" warning.

```php
/**
 * @scramble-return array{
 *   id: int,
 *   name: string,
 *   description: ?string,
 *   status: ProjectStatus,
 *   owner: array{id: int, name: string},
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
public function store(StoreProjectRequest $request)
{
    $project = $request->user()->projects()->create($request->validated());
    $project->load('owner');
    return (new ProjectResource($project))->response()->setStatusCode(201);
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
export type Project = S['ProjectResource']
export type ProjectStatus = S['ProjectStatus']
```

Plain aliases. Override a field (`Omit<…> & {…}`) only after verifying it is wrong in `schema.d.ts` — and then
prefer fixing the PHP docblock.

### 5. Use it in a hook

```typescript
// client/src/hooks/useProjects.ts
import type { Project } from '@/lib/api-client/types'
export type { Project }

export const useProjects = (params: { q?: string; status?: ProjectStatus }) =>
  useQuery({ queryKey: ['projects', 'list', params], queryFn: () => apiFetch<Project[]>(`/projects?${qs(params)}`) })
```

Routes import types from the hook file. Query keys start with the resource (`['projects', …]`); after a mutation,
invalidate the prefix.

**Never** define an API response type inline in a hook, route or component. **Never** hand-edit `api.json`,
`schema.d.ts` or `bruno/api/**`.

## Server conventions

- **Auth:** Sanctum bearer tokens (the SPA is on another origin, so no cookies). `POST /login` →
  `{access_token, token_type, user}`; the client stores the token in localStorage `auth_token`. Tokens expire after
  `SANCTUM_EXPIRATION_MINUTES` (30 days); `sanctum:prune-expired` runs daily.
- **CORS** is locked to `CORS_ALLOWED_ORIGINS` (defaults: `FRONTEND_URL`, the local Vite origins, the Zevo hostname).
  Never `*`.
- **Sign-up is invite-only.** Staff create an invite (`POST /staff/invites`; the app sends no email — staff copy the
  `url`); `POST /register` needs its `invite_token`, assigns the invite's role and counts a use, in one transaction.
- **Roles:** spatie/laravel-permission without teams, roles from `App\Enums\Role` (`admin`, `member`). `admin`
  sees every project; a member sees their own. Check roles in Policies, not controllers.
- **Staff** is the global `users.is_staff` flag (not fillable; on every user payload), separate from roles.
  `Route::prefix('staff')->middleware(['auth:sanctum', 'staff'])`. `php artisan user:staff {email} [--create
  [--name=]] [--revoke]` grants/revokes non-interactively (the last staff user can't be revoked). Use
  `App\Services\StaffAccess` for grants so the API and the command log the same way.
- **Activity log:** models with `LogsActivity` record create/update/delete automatically. Call `activity()->log()`
  by hand only for events that aren't a plain model change (staff grant/revoke, invite create/revoke) — otherwise the
  change is logged twice. `GET /projects/{id}/activity` shows the pattern for exposing it.
- **Enums** for every closed set (status, role) — backed by string columns, never DB enums (Postgres can't `->change()` them).
- **List endpoints** return a plain array; `?per_page=N` (max 100) returns Laravel's paginator envelope instead.
  Filters are query params (`q`, `status`), `q` via `whereLike` (case-insensitive on both databases).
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

- PHPUnit Feature tests grouped by area: `server/tests/Feature/{Auth,Projects,Staff,Invites}/`; shared helpers in
  `tests/Concerns/` (`CreatesUsers`, `AssertsJsonKeys`). Every endpoint gets tests for its happy path, its
  validation, and its authorization boundary.
- Run on **both** databases before merging SQL or migration changes (CI runs both):
  ```bash
  cd server && composer test                                                         # SQLite in memory
  DB_HOST=127.0.0.1 DB_USERNAME=postgres DB_PASSWORD=postgres composer test:pgsql    # Postgres (acme_test)
  ```
  Postgres differs where SQLite is lenient: `like` is case-sensitive (use `whereLike`), DESC sorts NULLs first (add
  `NULLS LAST`), no `GROUP BY NULL`, foreign keys need the referenced table first, `->change()` can't alter an enum.
- `vendor/bin/pint` before committing PHP.

## Client conventions

- **Stack:** Vite, React, TypeScript, TanStack Router (file routes; `routeTree.gen.ts` is generated and
  gitignored — hence `vite build && tsc -b`), TanStack Query, TanStack Form + zod, Tailwind 4, stock shadcn (neutral,
  light + dark via `.dark`), lucide-react.
- **API calls** only through `apiFetch<T>()` (`lib/api.ts`): base URL from `VITE_API_URL` (includes `/api`), bearer
  header, JSON or FormData, throws `ApiError` (`status`, `message`, `errors`, `fieldError(name)`). A 401 clears the
  token and goes to `/login?next=…`. `queryString(params)` builds filters; `subscribeAuthToken` lets the shell
  re-render on login/logout. Auth state: `useUser`, `useIsLoggedIn`, `useIsStaff` (`hooks/useAuth.ts`).
- **Guards:** `beforeLoad: requireAuth | requireGuest | requireStaff` (`lib/route-guards.ts`). After login, follow
  `?next=` with `consumeNextParam()`. The router context carries `queryClient` for `ensureQueryData` in loaders.
- **Shared pieces — reuse, don't re-style:**
  - `PageContainer` (`width`: `full` lists, `wide` detail, `narrow` settings, `form` create/edit) wraps every route;
    `PageHeader` is the page's one h1 (description, actions).
  - `PageLoader`, `ErrorAlert` (lists a 422's field errors), `EmptyState` from `@/components/query-state`.
  - `AuthShell` / `AuthCard` for centred single-task pages (login, sign-up, reset).
  - `AppShell` (top bar, `NAV` in `__root.tsx`, account menu slot, theme toggle) and `SiteFooter`.
  - `StatusBadge` (`kind="project|role|invite"`) — labels and badge variants live in `lib/constants/index.ts`; never
    redeclare a status/label map in a route.
  - `fmtNum`, `fmtDate`, `fmtRelative`, `plural` from `@/lib/format`.
  - Selects: `NativeSelect` (`components/ui/native-select`) with `toOptions(VALUES, LABELS)`.
- **State in the URL:** list filters (`q`, `status`) live in validated search params (`validateSearch` with zod),
  so every view is linkable; update them with `navigate({ search, replace: true })`.
- **Forms:** TanStack Form's composition API — `useAppForm` (`lib/form.ts`, field components from
  `components/form-fields`) with a zod schema and `revalidateLogic`; show server validation with
  `ApiError.fieldError()`. `ProjectForm` is the worked example. Toasts (sonner) after mutations; `ConfirmDialog`
  before anything destructive.
- `NativeSelect`'s `className` sizes its wrapper (so the chevron stays inside); `toOptions(VALUES, LABELS)` builds
  its options.
- **Theme:** light/dark, stored in localStorage `theme`; `index.html` applies it before mount (keep in sync with
  `lib/theme.ts`).
- **Every component in `client/src/components/**` gets a `*.stories.tsx` next to it.** Keep components
  prop-driven (data + callbacks) so stories need no network; fixtures in `src/lib/fixtures/`. Storybook
  (`npm run storybook`) wraps every story in a memory router, a fresh QueryClient and the theme toolbar; the a11y
  addon fails a story on violations.

## Seeing the UI (Playwright)

```bash
npm run shot -- /projects                    # -> e2e/screenshots/projects.png (then Read it)
SHOT_USER=staff npm run shot -- /staff       # staff | admin (default) | member | none (logged out)
SHOT_FULL=1 npm run shot -- /projects        # full page instead of the 1280x800 viewport
SHOT_CLICK=Edit SHOT_NAME=edit npm run shot -- /projects/1   # click a tab/button first; SHOT_NAME suffixes the file
npm run e2e:serve                            # keep a seeded e2e stack up, then…
npm run shot:live -- /projects               # …screenshot against it: no reseed, no lock, ~3s, parallel-safe
```

E2E (`npm run e2e`, `npm run e2e:ui`) runs against **its own** stack: SQLite file `server/database/e2e.sqlite`
(reseeded every run, `migrate:fresh --seed`), API on 8010 and Vite on 5174 (override with `E2E_API_PORT` /
`E2E_CLIENT_PORT` when those are taken), its own Vite dep cache. Your dev servers and database are never touched. A
lock directory serialises runs so two reseeds never collide. Fixtures (`e2e/fixtures.ts`): `USERS`, `apiLogin()`,
`injectToken()`, `authedPage` (admin), `loginAs(user)`, `uid()`, and `createUser()` (a fresh user through a staff
invite + register — tests that change a user use one, never the seeded users). Log in through the API except in
tests of the form itself. The e2e stack sets `VITE_DEVTOOLS=off`, so screenshots have no devtools buttons.
The Playwright MCP server (`.mcp.json`) drives a headless browser live.

Seeded users (password `passwordpassword`): `staff@acme.example` (staff, no role), `admin@acme.example` (admin),
`member@acme.example` (member).

## Running the app

```bash
npm start                 # api :8000 + queue worker + web :5173
npm start -- storybook    # one service: api | queue | web | storybook (:6006)
npm stop | npm restart | npm run status | npm run logs [-- api]
```

`scripts/stack.sh` runs each service in its own process group (pids + logs in `.stack/`), binds `0.0.0.0` so
Captain Zevo's Traefik reaches it, and refuses to start a service whose port is taken. Under Zevo the app is
https://acme.localhost, the API https://api.acme.localhost, Storybook https://storybook.acme.localhost.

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

<!-- Add the rules this product's code must keep as they appear: invariants, which service owns which write,
     what each feature's tests guard. Long design notes go in docs/ with a link here. -->
