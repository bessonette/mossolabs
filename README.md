# Laravel + React template

A starting point for products built as a **Laravel 13 JSON API** and a separate **React SPA**, joined by a
generated contract:

```
PHP Resource (@scramble-return) → server/api.json (Scramble) → client schema.d.ts (openapi-typescript) → types.ts → hooks
                                                            └→ bruno/api/** (Bruno collection)
```

What you get, working end to end:

- **API:** Laravel 13 / PHP 8.4, Sanctum bearer tokens, Scramble OpenAPI (`/docs/api`), spatie roles
  (`admin`, `member`) and activity log, invite-only sign-up, password reset, a staff area (users, invites,
  `user:staff` command), and an example `Project` resource with policy, Form Requests, Resource, activity
  history and tests. PHPUnit runs on SQLite and Postgres.
- **Client:** Vite, React, TypeScript, TanStack Router / Query / Form, zod, Tailwind 4, stock shadcn (light + dark),
  Storybook (a story per component, a11y checks), auth and projects pages, the staff area.
- **Tooling:** `npm start` / `stop` / `logs` for the whole stack, Playwright e2e on an isolated database,
  `npm run shot` screenshots (so Claude can see the UI), a generated Bruno collection, GitHub Actions (API tests on
  both databases, client lint + build), Laravel Cloud deploy scripts for both apps.
- **Claude:** `CLAUDE.md` (the operating manual), Laravel Boost's MCP server and skills, the Playwright MCP
  server, and a devcontainer with Claude Code, run by [Captain Zevo](https://github.com/bessonette/captain-zevo).

## Start a new project

1. Create a repo from this template (GitHub: **Use this template**), clone it.
2. Rename the placeholder identity:
   ```bash
   scripts/init.sh "Northwind Portal"          # or: scripts/init.sh "Northwind Portal" northwind
   ```
   `Mosso Labs` → your name, `mossolabs` → your slug (hostnames, packages, database names, seeded emails). Run with
   `DRY_RUN=1` first to see the files.
3. Bring up the environment with Zevo (details in [.devcontainer/README.md](.devcontainer/README.md)):
   ```bash
   zevo add .
   zevo up <slug>
   ```
   The container's post-create step installs everything, creates `server/.env`, and migrates + seeds SQLite.
4. Inside the container:
   ```bash
   npm start            # api :8000, queue, web :5173 → https://<slug>.localhost
   npm run e2e          # Playwright against its own seeded stack
   cd server && composer test
   ```
   Log in as `admin@<slug>.example` / `passwordpassword` (or `staff@…`, `member@…`).
5. Commit, then replace this README's intro with your product's and start filling in "Product rules" in `CLAUDE.md`.

Without Zevo: you need PHP 8.4 (gd, intl, pgsql, sqlite), Composer, Node 22 and, for `composer test:pgsql`,
Postgres; then run `.devcontainer/post-create.sh` once.

## Adding a feature

Follow the pipeline in [CLAUDE.md](CLAUDE.md#type-safety-pipeline--always-follow-this): Resource with a
`@scramble-return` docblock → controller → `scramble:export` → `npm run apigen` → `npm run bruno:gen` →
`types.ts` alias → hook → route. `Project` is the worked example on both sides.
