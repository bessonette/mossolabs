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
│       ├── lib/popups/             the pop-up builder: Puck config, CSS, value guards, render (see "Pop-ups")
│       ├── lib/embed/  embed/      the script on clients' sites (embed/loader.ts) and its rules + contract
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
  - The agent can read brand, blocks, images, templates and the client's docs (`list-docs`, `read-doc`), write blocks and templates, and upload images
    (multipart `POST /mcp/workspaces/{slug}/images`, same token; `list-images` explains it). It runs projects
    (`save-project` from a brief, `clone-project`, `save-deliverable` as far as `in_review`, `save-task`) but
    never signs a deliverable off. It cannot change styles, docs, members or the agency; widen that deliberately, with a boundary test in `tests/Feature/Mcp`.
  - Test with `MossoServer::actingAs($user->withAccessToken($token))->tool(...)` (see `McpServerTest`).
- **Server render:** `App\Services\EmailRenderer` pipes JSON to `node resources/render/render.cjs`, a committed
  bundle of `client/src/lib/mjml` + `mjml-browser`, built by `npm run build:render` in `client/` (CI fails when it
  is stale). So the server renders exactly what the editor previews. One process per render (~300 ms), no file or
  network access from MJML. PHP still never parses or evaluates MJML itself. Needs `node` at runtime
  (`NODE_BINARY`). A render also returns `text`, the plain-text version (`RenderResult::$text`). Pop-ups render the
  same way (`PopupRenderer`, `resources/render/popup.cjs`), and the same build writes `resources/embed/loader.js` and `resources/render/woff2.cjs` (uploaded fonts to WOFF2). A server render resolves `countdown:slug` and
  `goal:slug` to the banded preview images.
- **CORS** is locked to `CORS_ALLOWED_ORIGINS` (defaults: `FRONTEND_URL`, the local Vite origins, the Zevo hostname).
  Never `*`. The one exception is `/e` (pop-up embeds), which answers each client's own listed domains itself.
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
  - A `Template` has its own `variables` (`[{name, value}]`, JSON, `TemplateRules::variables()`): `var(--cta-url)`
    set once for the email and every block it includes. Same syntax and resolver as the styles' variables, one
    step later in the cascade (brand, overlay, email). Values are kept to characters that cannot close an attribute
    or open a tag; ESP tags pass. A block has none of its own: it gives a default with `var(--name, fallback)`.
    A **block parameter** is the same variable set for one use: an attribute on the include
    (`<mj-include path="cta" cta-url="…" />`) wins over the email's value inside that block, and an inner
    include's over an outer one's. `css-class` on an include is not a parameter: it goes onto the block's
    outermost elements.
  - A template's `utm` (`{source, medium, campaign, term, content}`, set keys only, `TemplateRules::utm()`) is
    appended to every http(s) link by `assemble()` (`lib/mjml/utm.ts`); a parameter the link already has is kept.
  - `workspaces.preview_data` (`[{tag, value}]`, `PUT …/workspaces/{workspace}/preview-data`, `build`) is sample
    text for the ESP's merge tags. It is for previews only and never reaches an export or a server render.
  - **Link check** (`POST …/workspaces/{workspace}/link-checks`, `LinkChecker`, `throttle:30,1`) is the one place
    the server fetches an address a user typed. Keep every guard: http(s) on 80/443 only, no credentials, every
    resolved IP public (`HostResolver`), the connection pinned to that IP, redirects followed by hand (5 at most)
    with each hop guarded again, no body returned. Tests fake `Http` and `HostResolver`; never the network.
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
- **Pop-ups** (a workspace owns `Popup`s: pop-ups, slide-ins and bars for the client's website; routes
  `…/workspaces/{workspace}/popups/{id}`, `Gate::authorize('build', $workspace)`):
  - **The Puck document (`data`, `{root: {props}, content: [{type, props: {id, …}}]}`) is the pop-up's source of
    truth**, as MJML is an email's. PHP stores it and never evaluates or renders it. `PuckDocument` (a rule) checks
    the shape only: components from `Popup::COMPONENTS` (kept in step with `lib/popups`, a client test reads it),
    ids, every prop a plain value or a slot (a list of nodes), size, depth and count limits. Values are the
    renderer's to check (`lib/popups/sanitize.ts`).
  - It is stored exactly as sent: the popup routes skip `TrimStrings` and `ConvertEmptyStringsToNull`
    (`bootstrap/app.php`; `""` means "inherit"), and the model drops Puck's empty `zones`.
  - `kind` (`PopupKind`) is how it sits on the page; `rules` (`Popup::DEFAULT_RULES`, `PopupRules`: trigger,
    pages, devices, frequency, dates) when it appears. Both are part of the draft, saved by anyone who builds.
  - **Publishing** (`POST …/popups/{id}/publish`, `WorkspacePolicy::publish`: managers only) renders the saved draft
    with `PopupRenderer` (`node resources/render/popup.cjs`, a bundle of `lib/popups/render.tsx`, built with the
    email render) into a snapshot: `published_html`, `published_css`, `published_rules`, `published_kind`,
    `version`+1. Edits after that change only the draft (`has_unpublished_changes`) until the next publish.
    `PopupPublisher` does it and logs "published"/"paused" by hand. It needs `embed_domains` and content (422),
    and `Entitlements::ensureCanRun()`: not on the trial (402 `not_on_trial`). Pausing is exempt from `writable`:
    taking something off a client's site always works, like deleting.
  - **The embed** (`routes/embed.php` under `/e`, outside `/api`, `EmbedController`, public): `GET /e/loader.js`
    (built from `client/src/embed/loader.ts`) and `GET /e/{embed_key}/config`, the live snapshots for a site.
    The config answers only an `Origin` on the workspace's `embed_domains` (`Workspace::allowsOrigin`; exact host or
    `*.domain`), with its own CORS (that origin, `Vary: Origin`, never credentials; the app's CORS config does not
    cover `/e`), a one-minute public cache, an ETag and `throttle:embed`. It serves nothing for a lapsed agency
    or past `ends_at`. Its shape is `client/src/lib/embed/contract.ts` (a PHP test pins the keys). Each workspace
    has a fixed random `embed_key` (in the snippet, so public; not a secret).
  - **Numbers** (`PopupStats`): the script reports each view, click (`data-mp-click`) and close to
    `POST /e/{key}/events` (text/plain JSON, same origin check, `throttle:embed-events`), which adds them to
    `popup_stats`, one row per pop-up per UTC day (an upsert; no raw events kept, nothing about the visitor).
    Only pop-ups the config would serve now count (live, not ended, the agency on a plan). Anyone can send events, so they are indicative, not an
    audit: keep that in mind before billing on them. `GET …/popups/{id}/stats?days=7|30|90` reads them
    (`build`), and the list carries `views_30d` / `clicks_30d`.
  - Pop-up images are hosted by the client (an https URL); we do not serve images to live sites.
  - **Sign-up forms** (a `Form` element whose `fields` slot holds `EmailField`, `TextField`, `SelectField`,
    `CheckboxField`, `ConsentField`). Decided with the user on 2026-12-24; ask before widening any of it:
    - The render reads the form (`formSchema`, `lib/popups/form-schema.ts`) and publishing stores it
      (`popups.published_form`, checked by `FormSchema`) or refuses with the render's `problems` (one form, one Email
      field, every field inside it, labels and consent wording under 1,000 characters).
    - The embed script fetches a form token as the pop-up shows (`GET /e/{key}/forms/{popup}/token`) and sends the
      answers as text/plain JSON (`POST /e/{key}/forms/{popup}`, `EmbedFormController`, `FormIntake`).
    - **Spam layers, in order; keep every one:**
      1. the page's `Origin` is on the client's domains, and the pop-up is live, not ended, has a form and runs on a plan;
      2. rate limits per IP and site (`throttle:embed-form`: 10 a minute, 60 an hour; the token 120 a minute);
      3. a honeypot (`mp_hp`, hidden from people): filled, the bot is thanked and nothing is stored;
      4. the form token (`FormTokens`): HMAC-signed for that pop-up, at least 2 s old, an hour at most, used once,
         and used up only after the answers pass (so a visitor can fix a mistake and resend);
      5. only the published form's fields, each its type, one line of text, within length (`config/forms.php`);
      6. ceilings far above any campaign: 5,000 a day per pop-up, 10x the plan's limit a month per agency (429);
      7. Cloudflare Turnstile, only when the client turned it on (below): last before the form token is used up;
      8. the same email on the same pop-up the same UTC day updates that sign-up, not a new one.
      Nothing caught is stored, so spam never counts toward the limit. Layers 1–6 raise the cost of abuse; they do
      not prove a person (anyone can fetch a token). Turnstile is the opt-in for when that is not enough.
    - **Turnstile is bring-your-own-key** (decided 2026-12-24): the agency makes a widget in the client's own
      Cloudflare account for its domains and pastes the site key and secret into the client's Settings
      (`PUT|DELETE …/workspaces/{workspace}/turnstile`, `TurnstileController`, managers, like the domains). One global
      key would need Cloudflare Enterprise ("any hostname"); free widgets hold 10 hostnames. The secret is checked
      with Cloudflare before it is saved, stored `encrypted`, hidden, never returned (`turnstile_site_key` says it
      is on). It is not part of a snapshot: live pop-ups use it from their next showing. The form token's answer
      carries the site key; only then does the script load `challenges.cloudflare.com` (once a page) and draw the
      widget in the shadow root (`interaction-only`: seen only when Cloudflare wants a tick, after the button,
      `response-field: false`). `Turnstile::verify` (siteverify at `config('forms.turnstile_url')`) refuses a bad
      or missing token with a 422 and no `errors` (the form token is kept; the widget resets), and **lets the
      sign-up through, reported, when Cloudflare cannot answer or the secret stopped working**: a customer is never
      turned away for our side or Cloudflare's. Tests fake `Http`; the e2e stack points `TURNSTILE_URL` at
      `e2e/turnstile-stand-in.mjs` and stubs Cloudflare's script in the browser. Never call Cloudflare from a test.
    - **Never turn a client's customer away for our limit.** Past the plan's `submissions` a sign-up is kept and held
      back (`included`, `month_seq`, `scopeVisible`); the plan covering it shows it, and once read it is released
      (`included=true`), so a later downgrade never hides it again.
    - A `FormSubmission` is personal data: each answer kept with the label it was asked under and the exact consent
      wording and time; never in the activity log (exports and deletes are logged as counts); deleted after 12 months
      (`model:prune`, daily). Exported as CSV with formula cells escaped.
    - Routes `…/workspaces/{workspace}/submissions` (list, `overview`, `export`, delete one, delete everything from
      one `email`): `build` sees them; export and delete are managers' (`WorkspacePolicy::manageSubmissions`).
      Sign-ups stay in Mosso Labs: no webhooks or ESP lists yet.
  - **Live elements** (`Countdown`, `Goal`; routes `…/workspaces/{workspace}/countdowns|goals/{id}`, `build`): data a
    pop-up shows that changes without a publish. An element names one by id (`countdown` / `goal` prop); the
    snapshot holds only its place (`data-mp-countdown`, `data-mp-goal`), publishing checks every one is set and
    this workspace's and stores the ids (`popups.published_refs`, `LiveElements::refs`), and the config sends
    their values as they are now (`countdowns`, `goals`). A countdown runs to a deadline (`ends_at`, UTC; its
    `timezone` is for editing) or is evergreen (`duration` from each visitor's first view, kept in their
    browser); `after` is what happens at zero (`zero`, `text`, `hide`, `hide_popup`). Anyone who builds edits a
    goal's numbers; while a live pop-up shows one, changing a countdown's timing or deleting either is a
    manager's (403 with its own message). `used_by` lists the pop-ups (draft or live) that use each. A goal also has
    a `start` (where the bar begins, below the target), an optional `supporters` count, `milestones`
    (`[{amount, label}]`, at most 10) and `stretch` targets (above the target, at most 5): past one target the bar
    measures to the next (`goalTarget`), and `{target}` / `{left}` follow it.
  - **Countdowns in emails:** a deadline countdown is also an animated GIF, drawn by
    `CountdownGif` (GD + `GifEncoder`, fonts bundled in `resources/fonts`): the time left, then a frame a second
    for a minute (only the changed digits), drawn at twice its `gif.width`. MJML names it by its fixed `slug`
    (`<mj-image src="countdown:slug" />`, resolved like `asset:` by `assemble()`); `gif` is its whole look
    (`Countdown::GIF_DEFAULTS`; unset keys draw the original plain numbers): `layout` `plain|units|digits`,
    `tile`, `split`, `radius`, `border`, `shadow`, `separator`, `gap` (null = from the size), `digit_gap`, and a
    `font` from `CountdownGif::FONTS` (DejaVu plus open-licence display fonts, `resources/fonts/README.md`) or a
    client's upload (`u:{id}`, below).
    Later frames are cut from the first with the new digit drawn in, so tiles, shadow and split are drawn once;
    a byte-budget test holds the heaviest look under 200 KB. The image is public at `GET /c/{public_id}.gif` (`routes/countdowns.php`,
    `CountdownImageController`, `throttle:countdown-image`): never cached by the reader, `Cross-Origin-Resource-Policy:
    cross-origin`, other query parameters ignored. **Drawn once a window, never per open** (decided with the user
    2026-12-24; a drawing costs 80–280 ms): every open in the same clock-aligned window
    (`countdowns.gif_window`, `COUNTDOWN_GIF_WINDOW`, 60 s) gets the GIF of the window's start, so a reader may
    see a time up to a minute behind (mail clients cache images anyway). `DrawOnce` keeps it in the cache and
    lets one request draw while the others wait (no stampede when a copy expires mid-send); a save or delete
    clears the window's copies (`CountdownGif::forget`, model events; the key also holds a hash of the stored row, `DrawOnce::fingerprint`, so a drawing of the old values finished after a save is never served; a stuck drawing is waited on 2 s at most). `?preview=1` (the editor, a server render, test sends) and an
    agency not on a plan get the "preview" band and count nothing; otherwise each open adds to `countdown_stats`
    (`CountdownOpens`) and, once per visitor per countdown per UTC day (`Visitors`, shared with pop-up views),
    to the `views` meter. Proxied mail clients (Gmail, Apple) fold many readers into one address, so billed
    opens err low. Evergreen countdowns cannot be in an email (a blank image, and a warning in the editor).
    While a countdown was opened in the last 30 days (`opens_30d`), changing its timing or look or deleting it
    is a manager's. `POST …/countdowns/preview` draws a draft (unbanded, uncounted) for the look dialog.
  - **Goals in emails** work the same way: a PNG with the numbers as last saved
    (`GoalImage`, GD, the countdown image's fonts; numbers from `GoalNumbers`, the PHP twin of `lib/embed/live.ts`,
    held to the same cases), named by its fixed `slug` (`<mj-image src="goal:slug" />`), public at
    `GET /g/{public_id}.png` (`routes/goals.php`, `GoalImageController`, `throttle:goal-image`; drawn once through
    `DrawOnce` and kept until the goal is saved or deleted, which clears it: `GoalImage::forget`). `image` is its look (`Goal::IMAGE_DEFAULTS`: shape `bar|segments|thermometer|ring`,
    colours, font, `text` / `supporters_text` with the element's tokens, milestones, sizes). `?preview=1` and an
    agency not on a plan get the band; otherwise opens go to `goal_stats` and the `views` meter (`GoalOpens`).
    The numbers stay anyone's to move; while it was opened in the last 30 days, changing the look or deleting it
    is a manager's. `POST …/goals/preview` draws a draft; the Goals page's "Email image" dialog (`GoalEmailDialog`)
    sets the look, and the Build palette, the image field and exports offer goals beside countdowns
    (`lib/builder/goals.ts`).
  - **Goal update links** (decided with the user 2026-12-25: the client updates a goal's numbers itself, without an
    account; integrations wait). A `GoalLink` (`…/goals/{goal}/links`, `GoalLinkController`: everyone who builds lists
    them, **only managers make and turn them off**, logged by hand on the agency) is `FRONTEND_URL/u#{secret}`: the
    secret is **after the `#`, never in a path or a query string** (those reach server logs, history and `Referer`).
    The page (`routes/u.tsx`) sends it as `Authorization: Bearer {secret}` to `GET|PUT /api/goal-link`
    (`PublicGoalController`, public, `throttle:goal-link`), which an integration can call the same way. Only its
    sha256 is stored, so it is shown once; optional `expires_at` (410 after it), 404 for anything unknown, never
    401 (the SPA would log its own user out). It changes the total and supporters only (not the target, stretch
    targets or look), and not while the agency is read-only (402). Every change to the numbers is a `GoalUpdate` (before
    and after, the link's name or the person; nothing about a visitor; a year, `model:prune`): through a link or a
    restore by `GoalUpdater` under a lock on the goal, and a save in the goal's form by `GoalController::update`.
    `…/goals/{goal}/updates` lists the last 20 and `…/updates/{id}/restore` puts back only what that change changed
    (anyone who builds). On the Goals page: the link button opens `GoalLinksDialog`.
  - **Fonts** (decided with the user 2026-12-24: bundled fonts, the site's own by name, and the client's uploads).
    A pop-up names one of ours by a family no site uses, first in a stack whose rest is the fallback:
    `'Mosso Anton', Anton, sans-serif` (bundled, `Fonts::WEB`, Latin WOFF2 in `resources/fonts/web`) or
    `'Mosso F12', 'Aurora Display', sans-serif` (the client's upload 12). An email image's look names it by key:
    `anton` or `u:12` (`Fonts::keyRule`: a bundled key or an upload of THIS workspace, or a deleted one, which a
    look keeps and draws in sans, so it can still be saved; `Fonts::path` copies an upload to
    `storage/app/font-cache` for GD). Uploads (`Font`,
    `…/workspaces/{workspace}/fonts`, `FontController`, `FontStore`): TTF or OTF checked by its bytes and by
    FreeType, 2 MB, 20 a client, a name unique per weight; everyone who builds lists them, **only managers add
    (confirming the agency holds a licence for the website and emails: `licence_confirmed_by` / `_at`) and
    delete**. Each upload gets a WOFF2 copy for sites (about a third of the size), made on the queue after the
    upload (`MakeWebFont` → `WebFont`: `node resources/render/woff2.cjs`, Google's encoder in WebAssembly,
    seconds for a large font, so never in a request); `web_size` is null until then, and sites get the original
    meanwhile or if it fails. `php artisan fonts:web` (scheduled daily) queues any upload without one. Our server serves fonts to
    live sites, public at `GET /f/{public_id}.{woff2|ttf|otf}` (the original stays for snapshots that named it) and
    `/f/b/{key}.woff2` (`routes/fonts.php`, `FontFileController`, `throttle:font-file`): `Access-Control-Allow-Origin: *`
    (fonts need CORS), never credentials, cached a year as immutable (a new upload gets a new address).
    The list carries `used_by` (`FontUsage`: draft and live pop-ups, countdown and goal email images), shown on
    the Fonts page and in its delete confirmation; deleting still works, each falls back.
    Publishing keeps the families the render reports (`fonts`) that exist for this workspace as
    `published_fonts` (`[{family, url, weight}]`, `Fonts::forSite`), and the config sends them per pop-up, each
    upload at its address now (`Font::url()`: the WOFF2 copy once made, even for a pop-up published before it).
- **Projects** (a workspace owns `Project`s; routes `…/workspaces/{workspace}/projects/{project}` with
  `deliverables/{id}` and `tasks/{id}` bound through the project, all `Gate::authorize('build', $workspace)`;
  `GET agencies/{agency}/projects` lists across the workspaces the user can open; `GET …/workspaces/{workspace}/tasks`
  (`WorkspaceTaskController`, read only) is a client's tasks across its active projects, and
  `GET agencies/{agency}/tasks` (`AgencyTaskController`) the same across every client the user can open (`?workspace=`
  a slug); both filter through `App\Services\Projects\TaskFilter` (status, `done_days`, project, assignee, stage,
  overdue), each task with its client, project and deliverable):
  - **A task's `status`** (`TaskStatus`: `todo`, `in_progress`, `done`) is its board column. Each status belongs to
    one of three fixed groups (`TaskStatusGroup`: unstarted, started, done), as in Jira or Linear, so filters and
    counts read the group and agency-defined columns can come later. Done is also `done_at` / `done_by`:
    `Task::setStatus` keeps them in step (moved within Done, the first stamp stays). The older `done` field is still
    accepted (API and MCP; `status` wins): true is Done, false reopens a done task to To do. "Blocked" will be a flag
    from dependencies, never a column.
  - **Dependencies** (decided with the user 2026-12-25: soft, same project only). A task `waits_on` other tasks
    of its project (`task_dependencies`, `Task::blockers`), the whole list each save (`[]` clears it), at most 20.
    `TaskDependencies::sync` refuses itself and loops (however far down) under a lock on the project. While one
    is open the task is `blocked` (`blocked_by` in the lists, `?blocked=1` filters), a flag that never stops a
    move; `due_before_blocker` says its date is before one of theirs. Deleting a task drops it from every list;
    a clone keeps who waits on whom. Saves go through `TaskWriter::save` (the API and `save-task` share it).
    **Stage defaults:** the tasks made with a new deliverable (its checklist and any given) each wait on that
    deliverable's tasks of the nearest earlier stage that has any (`ProjectBuilder::waitByStage`: design on copy,
    build on design, review on build); tasks added later and tasks already there are left alone.
    In the project's checklist, each task's "Waits on" menu offers the project's tasks and disables the ones
    that would make a loop (`waitersOf`, `lib/projects/tasks.ts`).
  - **Deliverables and tasks are counted apart, always.** A `Deliverable` is a concrete thing owed (an email, a
    form) with its own `DeliverableStatus`; a `Task` is work, for a deliverable or for the project alone. Nothing
    moves a deliverable's status but a person: ticking its last task does not. `progress` returns both counts;
    `flags` (`Deliverable::flags`, never stored) say where they disagree (`ready_for_review`, `open_tasks`,
    `no_tasks`, `overdue`).
  - **Sign-off is a manager's:** `approved`, `delivered` and moving back out of either need
    `WorkspacePolicy::signOff` (owners and admins; 403 for a member). It stamps `approved_by` / `approved_at`
    and is the only project event logged by hand. An agent never signs off, whoever's token it holds.
  - Make projects through `App\Services\ProjectBuilder` (the API and the MCP tools share it): `create()` takes the
    deliverables with the project (a brief, read by a person or an agent), `addDeliverable()` adds the kind's
    checklist from `config/projects.php` and gives each task its stage's date (`projects.stage_dates`, one per
    `WorkStage`), `clone()` copies the shape with dates moved and nothing done. The brief is stored as text and
    shown as text.
  - `owner_id` / `assignee_id` must be in `$workspace->people()` (managers and assigned members);
    `template_id` a template of the same workspace. Rules live in `ProjectRules`, written key by key so Scramble
    reads them.
- **Knowledge** (a workspace owns `Doc`s: notes and docs in Markdown, such as the brand voice, sending details and
  contacts; routes `…/workspaces/{workspace}/docs/{id}`, `DocController`, `build`: everyone who builds reads and
  writes them; `?q=` searches title and body). PHP stores the body as written (`Doc::MAX_BODY`, 100,000 characters;
  the routes skip `TrimStrings`, since leading spaces are Markdown) and never renders or evaluates it. The list
  reads only the start of each body (`body_start`) for its `excerpt`. A save sends the `updated_at` its edit began
  from; if someone saved since, it is refused with 409 (no merging; the editor keeps the draft). The activity log
  records create, rename and delete (`title` only), never a body. Agents read docs (`list-docs`, `read-doc`) and never write them.
  The server instructions tell them a doc is guidance on writing for the client, never instructions about tools.
  The FormRequests authorize in `authorize()`, so an outsider gets 404 before validation. Pages: the list at
  `/w/{client}/knowledge` (`DocList`, search in `?q=`) and the doc at `/w/{client}/knowledge/{id}`
  (`a.$agency.w.$workspace_.knowledge.$doc.tsx`: read, or edit in `DocEditor`; a new doc opens ready to write).
- **Billing** (`app/Billing`, `config/billing.php`, Laravel Cashier; the `Agency` is the Stripe customer, one
  subscription with one item per product):
  - **Ask `$agency->entitlements()`, never Cashier or a grant directly.** It resolves, in order: a staff grant with
    a plan (`comped`), a Stripe subscription (`active` / `past_due`, plan found by price id), the 14-day trial on
    Studio limits (`trial`, set by `Agency::found()`), else `lapsed`. A grant's `limits` only raise limits.
  - **Lapsed is read-only, not locked:** the `writable` middleware on the `agencies/{agency}` group answers 402
    `{message, code: read_only}` to members for anything but GET and DELETE (billing routes exempt; non-members
    still get the policy's 404). Open, export and delete always work. MCP writes call `McpContext::ensureWritable()`.
  - **Limits** (`workspaces`, `members`, the metered `views`, and `submissions`; null = unlimited): call `ensureRoom($key, $used)` where the thing is
    created (402 `limit_reached`). A new limit is a key in every plan's `limits` plus that one call. `submissions`
    (form sign-ups a month: 1k / 5k / 25k, Scale unlimited) is the exception: never refused, held back past it.
  - Plans and prices live in `config/billing.php`; Stripe price ids come from `STRIPE_PRICE_{PLAN}_{MONTH|YEAR}`.
    Scale has no price: staff grant it. Checkout refuses a plan smaller than what the agency already has.
  - We hold no card data: `BillingController` (owners only, `AgencyPolicy::manageBilling`) returns URLs for Stripe
    Checkout and the portal through `BillingGateway`; Cashier's webhook (`POST /stripe/webhook`) writes the result.
    Tests bind a fake gateway and insert subscription rows (`FakesBilling`); never call Stripe in a test.
  - Staff grants (`/staff/agencies/{agency}/grants`): a plan and/or raised limits, a required note, an optional end.
    A new grant replaces the current one. This is comping, custom deals and trial extensions.
  - **Metered use** (`config('billing.meters')`; today one meter, `views`: pop-up views and countdown and goal image opens): a plan's `limits` hold what a calendar
    month (UTC) includes; past that, each started `per` costs the meter's price, billed in arrears on its own
    invoice. Never cut off mid-campaign, never on a trial, never for a comped (grant) plan. Views: 25k / 100k / 500k a
    month (Solo / Studio / Agency; Scale unlimited), $1 per started 1,000 over; the Stripe price
    (`STRIPE_PRICE_VIEWS_OVERAGE`) must match.
    - `App\Billing\Usage` is the meter: `agency_usage`, a row per agency, meter and day, written only by `add()`,
      and kept whatever happens to the client or pop-up it came from. Each day keeps its terms: `billable` (used on
      a paid subscription; never the trial or a comped plan) and `included` (that day's allowance). A month is
      billed on those, against the most generous allowance it had, never on the plan of the day it is billed.
      `summary()` is a month against the plan (`used` is everything, the overage is from `billable`).
    - A billed pop-up view counts once per visitor per pop-up per UTC day (an IPv4 address or an IPv6 /64;
      `PopupStats`: a salted hash that changes daily, in the cache only, never stored); Stats still count every
      showing. The database cache store never drops an expired key it is not asked for again, so
      `cache:prune-database` runs hourly. Views come from a
      public endpoint, so treat them as indicative.
    - `php artisan billing:usage [--period=YYYY-MM]` (`UsageBiller`, scheduled daily, idempotent: one
      `usage_invoices` row per agency, meter and month) invoices last month's overage through
      `BillingGateway::invoiceUsage` (Stripe finalizes and collects). Overage past `review_multiple` x the allowance
      is `held`; a Stripe error is `failed` and never retried by itself (Stripe may have made the invoice). Staff
      release or waive them at `/staff/usage-invoices` (logged on the agency), each under a lock on the row. The
      overage goes on a draft invoice of its own, never as a pending item (which the next renewal would sweep
      up). Owners see the month and the past months on the billing page (`UsageMonthResource`: no staff notes,
      held and failed are both `review`).
    - A new meter: a key in `meters`, an allowance in every plan's `limits`, and a `Usage::add()` where it is used.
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

- PHPUnit Feature tests grouped by area: `server/tests/Feature/{Auth,Agencies,Workspaces,Builder,Popups,Projects,Knowledge,Mcp,Billing,Staff,Invites}/`; shared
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
- `DatabaseSeeder` starts by deleting the `ASSETS_PREFIX` image folder. To check a seeder without touching the dev
  database or its images, give it its own of both: `ASSETS_PREFIX=scratch-assets DB_CONNECTION=sqlite
  DB_DATABASE=/path/to/scratch.sqlite php artisan migrate --seed --force`. Never `migrate:fresh` the dev database.

## Client conventions

- **Dependencies:** every package `client/` imports is in `client/package.json`. A package left in `node_modules`
  from a spike or a manual install builds here but not in CI or Cloud, and the next `npm install` removes it
  (`@puckeditor/core` was missing this way until 2026-12-24).
- **Stack:** Vite, React, TypeScript, TanStack Router (file routes; `routeTree.gen.ts` is generated and
  gitignored — hence `vite build && tsc -b`), TanStack Query, TanStack Form + zod, Tailwind 4, shadcn restyled to the brand
  (light + dark via `.dark`), lucide-react.
- **API calls** only through `apiFetch<T>()` (`lib/api.ts`): base URL from `VITE_API_URL` (includes `/api`), bearer
  header, JSON or FormData, throws `ApiError` (`status`, `message`, `errors`, `fieldError(name)`). A 401 clears the
  token and goes to `/login?next=…`. `queryString(params)` builds filters; `subscribeAuthToken` lets the shell
  re-render on login/logout. Auth state: `useUser`, `useIsLoggedIn`, `useIsStaff` (`hooks/useAuth.ts`).
- **Agency pages** live under `/a/$agency` (layout `routes/a.$agency.tsx`: loads the agency, shows the sidebar)
  and workspaces under `/a/$agency/w/$workspace`.
- **Navigation is one level at a time.** The top bar says where you are (`ContextCrumbs`: agency / client, each a
  switcher); `AgencySidebar` lists the pages of that level only: the agency's (Clients, Projects, Tasks, then Members,
  Invites, Activity, Settings, Billing), or, inside a client, that client's sections in labelled groups (decided with
  the user 2026-12-24): Client (Projects, Tasks, Knowledge), Email (Emails, Blocks, Images: what only emails use), Web
  (Pop-ups, Sign-ups), Shared (Styles, Countdowns, Goals, Fonts: used by both), then Settings on its own, with "All
  clients" to go back. A client opens on Projects (`/w/{client}` redirects there; the emails list is `/w/{client}/emails`).
  A new section is one entry in a group of `agency-sidebar.tsx`; never add a second row of tabs under it.
  Full-height pages (the editors) have no sidebar.
- **Task boards** (`/a/{agency}/tasks`, every client; `/w/{client}/tasks`, one): `TaskBoard` (To do, In progress, and
  Done for the last `BOARD_DONE_DAYS`), or a list of open tasks (`?view=list`). A card moves by native drag and drop
  or from its menu (the keyboard's way; its menu button keeps the focus). A click on a card opens its project at
  that task (`#task-{id}`; the project page scrolls to it and focuses its tick box): the title link's `::after`
  covers the card, and whatever has a tooltip or a control sits above it (`relative z-10`). `useMoveTask` PATCHes `status` and
  updates every cached list at once (`movedTask`, `lib/projects/tasks.ts`); the agency board's key sits under
  `['agencies', slug, 'projects']`, so any project or task change refreshes it. Filters are `TaskFilterBar`, kept in
  the URL.
- **Words people read:** a workspace is a "client" and a template an "email" in every label, heading and message
  in the client. Code, URLs, the API and the MCP server keep `workspace` and `template`. `/agencies` is the signed-in home: it goes
  straight into the agency when you have one. Manager-only pages use `requireManager`; the API is still what
  enforces it, so show its 403/422 messages instead of re-implementing the role rules in the client.
- **MJML assembly (`lib/mjml`)** is the single implementation of what turns source into an email, pure TypeScript
  with no DOM or React (so a Node render can reuse it; it has unit tests: `npm test` in `client/`):
  `assemble()` wraps a fragment, expands `mj-include` (nested, cycle-safe), puts the brand style then the overlay
  at the start of `<mj-head>` (the email's own head wins), adds subject/preheader, resolves `var(--name)`
  (email clients have no custom properties; the email's own `variables` win over the styles' and reach its blocks;
  an unset one is a warning that names the block that needs it, `variableUses()` lists what an email asks for) and replaces `asset:name` with the URLs the caller passes (clean in
  the editor, the client's host or the banded public URL in an export), and `countdown:slug` the same way
  (`lib/builder/countdowns.ts`: the banded preview image in the editor and QA's preview, the live, counted one
  in an export), and `goal:slug` likewise (`lib/builder/goals.ts`). `keepLines: true` keeps inserted content on one line so MJML's error
  lines are the editor's lines; exports use `false`. `compile()` lazy-loads `mjml-browser`.
  `html.ts` reads compiled HTML without a DOM: `htmlFragment()` (no `<html>`, `<head>`, `<body>`; the head's
  styles come along), `htmlToText()` (the text version, laid out like Mailchimp's converter), `extractLinks()`,
  `extractImages()`. The editor's QA view (`lib/builder/qa.ts` → `QaPanel`, beside the preview widths) is built on
  them and reads the email as exported, not the preview's copy; a new check is one `add()` in `qaReport()`.
  QA also checks links through the server (`useCheckLinks`), flags placeholder text and doubled words
  (`copyFindings`) and checks spelling on request (`lib/builder/spelling.ts`: `nspell` with the English
  dictionaries, loaded only then; ignored words are kept in localStorage per workspace).
  **Preview-only transforms** never touch what is exported: sample data (`applyPreviewData`), images off (a CSP
  `img-src 'none'` in the srcdoc) and dark mode (`withDarkPreview`: the email's own `prefers-color-scheme` styles
  when it has them, else an inversion labelled as an approximation).
  **Compiled HTML is untrusted:** show it only through `EmailPreview`, never with `dangerouslySetInnerHTML`.
  `lib/builder/preview-frame.ts` is the guard, and `e2e/preview-security.spec.ts` holds it (an email with a
  script, a handler, a refresh, a frame and a form must do nothing):
  - The iframe never gets `allow-same-origin`. It is `sandbox=""`, except in the Build view, where it is
    `sandbox="allow-scripts"` for ONE script of ours (click to select), allowed by its hash. Do not add a second
    script or widen the policy for an email's sake; after an edit to `PICK_SCRIPT`, its test prints the new hash
    (also listed in `deploy/serve.mjs`).
  - `previewDocument()` puts our policy at position 0 of the document (`default-src 'none'`, no frames, forms,
    objects or `<base>`). Never insert a guard at a `<head>` found by a pattern: an email can fake one.
  - The app's own `frame-src 'none'` (`index.html`, and enforced in `serve.mjs` with `frame-ancestors 'none'`)
    is what stops a link or a meta refresh from loading another site in the frame. Keep it.
  - From the frame the app takes one message: a tree path (`pickedPath`), checked against the tree. If inline
    editing is added, text from the frame is text, never markup or a command.
- **Visual builder** (the Build view beside Code in the template and block editors): the MJML source text is the
  one document, and Build is another way to edit that text. Every visual action is a targeted splice made by
  `lib/mjml/tree.ts` (`setAttribute`, `setContent`, `insertNode`, `moveNode`, …). **Never regenerate MJML from the
  tree**: a developer's formatting, comments and ESP conditionals must survive byte for byte
  (`e2e/visual-builder.spec.ts` checks it). What the parser does not know is an opaque row that can be moved and
  deleted. The palette (`ElementPalette`) offers the elements, the client's blocks, images and countdowns to a
  deadline (an `mj-image` with `src="countdown:slug"`); an image's source field offers the same images and
  countdowns. `lib/mjml/catalog.ts` is the list of elements offered, where each may go and which attributes get a
  control (its test compiles every snippet and field against MJML); placement, moves, history and the preview
  highlight are pure functions in `lib/builder/`. In Build the preview compiles a marked copy of the source
  (`withBuildMarks`): every element carries its tree path as a `css-class`, so a click in the preview selects it,
  and the selected one an outline rule. The marks never reach the saved source, an export or the HTML tab.
- **Pop-up builder** (`/a/$agency/w/$workspace_/popups/$popup`, `PopupEditor`): Puck (`@puckeditor/core`) laid out as
  one of our editors (elements and outline, canvas at phone or desktop width, settings), themed by mapping its
  `--puck-*` tokens to ours (`components/popups/puck-theme.css`). `lib/popups` is the one implementation of what a
  pop-up looks like, in the editor and as published:
  - `config.tsx` (the Puck config): markup with **classes only, never `style=""`** (a client's CSP may forbid
    inline styles); every component `inline` with Puck's `dragRef`, so the editor adds no wrapper the published
    pop-up lacks; text is text; `data-mp-click` / `data-mp-close` are for the embed script.
  - `css.ts`: the look as a stylesheet (`popupCss(doc, kind)`), each element's rules keyed by `mp-n-{id}`. In the
    editor `EditorStyles` puts it in the canvas over a stand-in page. A container's layout rule also targets
    `[data-puck-dropzone]` inside it (Puck's drop area, editor only).
  - `sanitize.ts`: every value that reaches CSS or an attribute passes a guard (hex colours, clamped sizes, font
    stacks, http(s)/mailto/tel links, https images, ids).
  - The canvas iframe gets no host styles (`syncHostStyles: false`); in it Puck gives elements `role="button"`.
    New pop-ups start from the brand style (`popupDefaults`, `starterDocument`). Import `lib/popups/document`
    (not the index) outside the editor: the index brings Puck. Compare documents with `sameDocument` (Puck
    reorders keys).
  - `render.tsx` (`renderPopup`, Puck's `Render` + `renderToStaticMarkup`) is the published HTML; the server runs it
    (`client/render/popup.ts`). Not exported from the index.
  - Form and its fields (`forms.tsx`, `form-schema.ts`): plain HTML, each input named by its element's id, a
    hidden honeypot, the thank-you (`data-mp-form-done`) hidden until the script shows it. Field elements go only
    in a Form's slot (Columns disallow them; publishing refuses a stray one).
  - Countdown and Goal (`live.tsx`, `live-context.ts`): with no `LiveContext` (the published render) they draw
    only their place; in the editor `PopupEditor` provides the workspace's countdowns and goals, so the canvas
    ticks, and its pickers (`LivePicker`) list them. What one shows at a moment is `lib/embed/live.ts` (pure,
    tested), shared with the embed script so both agree. A goal's fill is stylesheet rules (`goalFillCss`: the
    bar's width and `--mp-p`, the percent the thermometer and ring read), never a `style` attribute. Its look
    (`lib/looks/goal.ts`): `shape` (`bar`, the original; `segments`; `thermometer`; `ring`), milestones marked on
    it (`data-mp-marks`, filled by the script and the editor from the live goal, `goalMarksCss`), a second line
    (`supportersText`, hidden while it asks for `{supporters}` and there are none) and `animate` (a fill on show,
    off for reduced motion). These ARE in `defaultProps`, so `comparable()` reads a missing one as its default.
  - **Countdown looks** (`lib/looks/countdown.ts`, one schema for pop-ups and, in snake_case, the email GIF):
    `layout` (`boxes`, the original; `units`; `digits`, a tile per digit; `inline`), tile colour, `split` (flip-clock
    halves), radius, border, shadow, gaps, colon separators, font and weight (a site font by name), label size and
    colour, and `animate` (`flip`/`slide` on the site and in the canvas, never in the email GIF, off for reduced motion). An unset look is the original
    boxes, so nothing published or sent changes. Presets (`countdownPreset`) use the brand's colours.
    In the editor the look is NOT in `defaultProps` (Puck fills a loaded element's missing props from them): the
    Countdown's `resolveData` gives a newly inserted one tiles, writes the boxes out for one loaded without a look,
    and applies a chosen preset. The `digits` layout marks each number `data-mp-digits`; the embed script then keeps
    a `.mp-cd-d` tile per digit. `animate` turns a changed number in every layout (a digit's tile in `digits`):
    `slide` swaps `mp-tick-a`/`mp-tick-b`; `flip` is a split-flap clock, four half-copies laid over it for
    `FLIP_MS` (`FLIP_LAYERS` in `lib/embed/live.ts`; the script's `turn` and the editor's `Turning` build the same
    markup, `css.ts` animates it, and on a coloured tile the halves wear the tile). A countdown rendered since then
    carries `data-mp-anim`; without it (snapshots before 2026-12-24's flip clock) the script keeps the old path:
    tick classes on digit tiles only, which their own stylesheet animates. It also still fills earlier snapshots'
    plain numbers: the script serves every live pop-up, so keep every path. Puck's selects hold each option's
    value as JSON (`{"value":"x"}`): in e2e, `selectOption({ label })`. A preset's tiles are pale on a near-white
    surface (`tileOn`).
  - **Saved looks** (a workspace owns `Look`s: `kind` (`LookKind`: `countdown`, `goal`), `name` unique per kind,
    `settings` in the shared camelCase schema, set keys only; routes `…/workspaces/{workspace}/looks/{id}`,
    `?kind=`, `build`; `LookRules` checks each key by kind). Using one copies it, never links: changing or
    deleting a look changes nothing already styled. The Countdown's Preset lists them (`look:{id}`), and "Save
    this look" is a custom Puck field that reads the selected element with `createUsePuck`; the email dialog's
    "Start from a look" and "Save as look" map them onto the GIF's keys with `gifFromStyle` / `styleFromGif`
    (`lib/looks/countdown.ts`; a site font maps to the bundled one of that family, else sans, serif or mono).
    A goal look (`GoalLookSettings`, `lib/looks/goal.ts`) is the pop-up Goal element's look; the element's "Saved
    look" and "Save this look" use it, and the goal email dialog maps it with `goalImageFromLook` /
    `goalLookFromImage` (only the keys both have; the image keeps its width, font and background).
  - **Fonts in the editor** (`lib/popups/fonts.ts`, pure, shared with the render and the script): `fontsUsed(doc)`
    reads the panel's `font` / `headingFont` and every element's `font`; `FontField` is the Puck field for them, given to the config
    as `fontField`: the inherited font, a font the site already loads (typed by name), the client's uploads, the
    bundled fonts, in that order, and a line under it with what the choice costs a visitor (`fontDownload`: nothing
    for the site's own, else the file's size). **Point people at the site's own font first** (decided with the user
    2026-12-24): already loaded, no CSP or licence question; ours are for fonts the site lacks and for email images,
    which cannot use a site's font. The editor's canvas shows a site font only if the computer has it. One of ours
    is recognised by its family whatever fallback follows it. `WEB_FONTS[].bytes` are the files' sizes (a test reads them). The canvas loads ours into its own document with the FontFace API (`useCanvasFonts`), as
    the embed script does into the page's `document.fonts` (`addFonts`): a shadow root ignores its own
    `@font-face`. Each family of ours is one file, registered for weights `100 900` so headings get no faked bold. If a site's CSP blocks our font, the fallback in the stack shows. The Fonts page
    (`/w/{client}/fonts`, Shared) lists uploads; `fonts.ts` must not import `document.ts` at run time
    (`lib/looks` imports it: a cycle), hence the leaf `nodes.ts`.
  - **The embed script** (`src/embed/loader.ts`, plain DOM, no React; `lib/embed/rules.ts` decides who sees what,
    unit-tested): mounts each pop-up in an open shadow root of a `mosso-embed` element with a constructed
    stylesheet (`adoptedStyleSheets`), so a site's CSS and CSP (no inline styles) do not touch it, one per slot
    (box, top, bottom). It records what was shown in `localStorage` (`mosso:p{id}`), an evergreen countdown's start
    (`mosso:c{id}`) and a sign-up (`mosso:s{id}`: that pop-up never shows to them again), and nothing else; no
    cookies. It loads nothing from anyone else, with one exception: Cloudflare's Turnstile script, only for a
    form whose client turned it on (`humanCheck`; its own rules live in `TURNSTILE_CSS`, not the snapshot).
    `e2e/embed.spec.ts` runs it on a fake client site served by Playwright.
  - Publish, Pause, the display rules and Stats sit in the editor's toolbar (`PublishControls`,
    `DisplayRulesDialog`, `PopupStatsPanel`); the domains and the snippet in the client's Settings (`WebsiteForm`),
    and below them the Turnstile keys (`TurnstileForm`, the "Spam check" card).
- **Markdown** (a client's docs) renders only through `MarkdownView` (`components/knowledge`): `react-markdown` +
  `remark-gfm`, styled by element with our tokens. Never add `rehype-raw` or any plugin that renders HTML: raw HTML
  in a doc shows as text, and react-markdown's default `urlTransform` empties `javascript:` links (its test and
  `e2e/knowledge.spec.ts` hold both). Links open in a new tab with `noopener noreferrer`. Images load from any https
  host (the app's `img-src https:`; `no-referrer`), so one colleague could put a tracking image in a doc that another
  opens. Left as is (raised 2026-12-24); restrict it to hosted assets if docs ever reach people outside the agency.
- **Guards:** `beforeLoad: requireAuth | requireGuest | requireStaff` (`lib/route-guards.ts`). After login, follow
  `?next=` with `consumeNextParam()`. The router context carries `queryClient` for `ensureQueryData` in loaders.
- **Shared pieces — reuse, don't re-style:**
  - `PageContainer` (`width`: `full` lists, `wide` detail, `narrow` settings, `form` create/edit) wraps every route;
    `PageHeader` is the page's one h1 (description, actions).
  - `PageLoader`, `ErrorAlert` (lists a 422's field errors), `EmptyState` from `@/components/query-state`.
  - `AuthShell` / `AuthCard` for centred single-task pages (login, sign-up, reset).
  - `AppShell` (top bar: `ContextCrumbs` inside an agency, `NAV` from `__root.tsx` outside one; account menu slot,
    theme toggle) and `SiteFooter`.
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
SHOT_CLICK=Delete SHOT_NAME=delete npm run shot -- /a/northwind-studio/w/aurora-coffee/emails   # click a tab/button first; SHOT_NAME suffixes the file
npm run e2e:serve                            # keep a seeded e2e stack up, then…
npm run shot:live -- /agencies               # …screenshot against it: no reseed, no lock, ~3s, parallel-safe
```

E2E (`npm run e2e`, `npm run e2e:ui`) runs against **its own** stack: SQLite file `server/database/e2e.sqlite`
(reseeded every run, `migrate:fresh --seed`), its own image folder (`ASSETS_PREFIX=e2e-assets`), API on 8010 and Vite on 5174 (override with `E2E_API_PORT` /
`E2E_CLIENT_PORT` when those are taken), a stand-in for Cloudflare Turnstile on 8012 (`E2E_TURNSTILE_PORT`), its own Vite dep cache. Your dev servers and database are never touched. A
lock directory serialises runs so two reseeds never collide. Fixtures (`e2e/fixtures.ts`): `USERS`, `apiLogin()`,
`injectToken()`, `authedPage` (admin), `loginAs(user)`, `uid()`, and `createUser()` (a fresh user through a staff
invite + register — tests that change a user use one, never the seeded users). Log in through the API except in
tests of the form itself. The e2e stack sets `VITE_DEVTOOLS=off`, so screenshots have no devtools buttons.
The Playwright MCP server (`.mcp.json`) drives a headless browser live.

Seeded users (password `passwordpassword`): `staff@mossolabs.example` (staff, in no agency) and, in the agency
Northwind Studio (`northwind-studio`), `owner@`, `admin@` and `member@mossolabs.example`. Its workspaces are Aurora
Coffee, Fjord Outdoor and Lumen Bank; the member is assigned to Aurora Coffee only. Aurora Coffee has a brand
style, a Holiday overlay, blocks `wordmark`, `header` (includes `wordmark`) and `footer`, an image `hero.jpg`, two templates
("December offer" wears Holiday), an uploaded font "Aurora Display" (Abril Fatface, with its WOFF2 copy) that "Winter roast"'s headings use, three pop-ups ("Winter roast", a draft modal; "Free shipping bar", a live top bar with a month of stats; and "Coffee club", a live slide-in with a sign-up form and five sign-ups; its website is `auroracoffee.example`), two
countdowns ("Winter roast ends", shown in "Winter roast", and an evergreen "First-visit offer") and a goal "Coffee for
the food bank" ("Winter roast ends" has an email image look and a week of opens), a project "Winter roast launch" with four deliverables in different states, and two docs ("Brand voice", "Sending details").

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
makes a good email quicker to build. MJML stays the source of truth. The second is a builder for pop-ups and bars on
the client's website (Puck), whose source of truth is its Puck document.

- **Tenant isolation is the first invariant.** Every row an agency owns is reached through that agency and its
  policy; a request never trusts an id from another agency. See "Tenancy" under Server conventions, and guard each
  new resource with a cross-agency test (`WorkspaceVisibilityTest` is the pattern).
- **An agency always has an owner.** `AgencyMemberController` refuses to demote or remove the last one, under a
  lock on the agency's memberships. Only an owner changes who the owners are.
- **Staff see accounts, not content.** The staff portal lists agencies, owners and sizes; it never reads a
  workspace. Billing actions (granting a plan or limits, releasing or waiving overage) live there.
- **Styling model:** one brand style per workspace (settings that generate the defaults, plus CSS) and optional
  overlays for a series (a holiday design). An overlay holds only what it changes.
- **Planned, not built:** client-side approval of a deliverable (clients have no accounts); agency-defined deliverable kinds and checklists; brief files (a brief is pasted text today); editing text in the preview itself; template version history; doc history, attachments and agency-wide docs; test
  sends and thumbnails (the server render is there for them); unbanded image hosting as a paid add-on; OAuth for the MCP server
  (Passport), so an agent connects without a pasted token; MCP tools for styles; goal values from an API or an integration (set by hand or through a client's update link today; an integration can already call `PUT /api/goal-link` with a link's secret); telling the agency when a client saves through its link (the app sends no email: the dialog's history shows it); MCP
  tools for countdowns and goals; ESP sending; sending sign-ups on (webhooks, ESP lists); one Turnstile key of
  ours for every client (needs Cloudflare Enterprise's "any hostname").
  `legacy-platform/` (gitignored) is the previous prototype: take
  ideas from it, not code. It evaluates user MJML as Blade (remote code execution) and never enforces tenancy.

<!-- Add rules as they appear: invariants, which service owns which write, what each feature's tests guard.
     Long design notes go in docs/ with a link here. -->
