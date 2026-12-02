# Dev container

Run by [Captain Zevo](https://github.com/bessonette/captain-zevo), which builds the container, gives it
stable HTTPS addresses (Traefik + mkcert) and keeps them across rebuilds. Nothing else is needed on
the host: no portless, no hand-written Traefik config.

## What's inside

- Debian bookworm, **PHP 8.4** (Sury) with cli, curl, mbstring, xml, zip, bcmath, intl, mysql, pgsql,
  sqlite3, redis, gd, opcache, xdebug (installed but **off**; `XDEBUG_MODE=debug php artisan ...`)
- **Composer**, **Node.js 22** + npm (npm is the only package manager; no pnpm/yarn lockfiles)
- **PostgreSQL 15** (Debian's), started by `start-postgres.sh` on every container start:
  `postgres`/`postgres` on 127.0.0.1:5432, databases `mossolabs_dev` and `mossolabs_test` (for `composer test:pgsql`).
  Not kept across rebuilds.
- Chromium's system libraries and fonts for **Playwright**; the browser itself is installed by
  `post-create.sh`.
- **Claude Code** (the official `ghcr.io/anthropics/devcontainer-features/claude-code` feature) and the
  VS Code extension.

## Setup

```sh
zevo setup        # once per machine: adopt or start Traefik
zevo add .        # register this checkout; reads customizations.zevo from devcontainer.json
zevo up mossolabs      # build + start (or open the folder in VS Code / `zevo open mossolabs`)
```

`zevo add` takes the name, slug and routes from `customizations.zevo`; a second checkout gets its own
addresses with `zevo add <folder> --slug mossolabs-lane2`. Zevo writes that checkout's addresses to
`.devcontainer/zevo.env` (gitignored).

| Address | Port | Service |
|---|---|---|
| https://mossolabs.localhost | 5173 | Vite (web) |
| https://api.mossolabs.localhost | 8000 | `php artisan serve` (API) |
| https://storybook.mossolabs.localhost | 6006 | Storybook |

Traefik reaches the container over a Docker network, so servers must listen on `0.0.0.0`, which
`npm start` (`scripts/stack.sh`) does. The ports are also forwarded to the host as
`http://127.0.0.1:<port>`.

## Lifecycle

- **postCreateCommand** `post-create.sh`: root `npm install` (its postinstall installs `client/`),
  `composer install`, `.env` + `APP_KEY` if missing, a migrated and seeded `database/database.sqlite`
  (only seeded when the file is new), `npx playwright install chromium`. Safe to re-run by hand.
- **postStartCommand** `persist-home.sh`: links `~/.claude` to `.devcontainer/home/claude` and keeps a
  copy of `~/.claude.json`, so Claude Code's login and history survive a rebuild; the shell history is
  in `.devcontainer/home/shell_history` (`HISTFILE`). This is the script Zevo writes for its
  `claude-code` extra on `zevo new --with claude-code`; `zevo add` writes nothing into an existing repo,
  so it ships here. `.devcontainer/home/` holds credentials and is gitignored.
- **postStartCommand** `start-postgres.sh`: see above.

## Performance notes

- Xdebug is off (`xdebug.mode=off` in the image, `XDEBUG_MODE=off` in `containerEnv`): in its default
  `develop` mode it made every API request 3–4× slower.
- `PHP_CLI_SERVER_WORKERS=4` in `server/.env` (uncomment it) lets `php artisan serve --no-reload` handle
  requests in parallel (ignored without `--no-reload`; restart the server after editing `.env`).
- `files.watcherExclude` / `search.exclude` keep VS Code off `vendor/`, `node_modules/` and `storage/`.

After changing the Dockerfile or `devcontainer.json`: `zevo up mossolabs --rebuild` (or "Dev Containers:
Rebuild Container").
