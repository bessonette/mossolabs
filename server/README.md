# Mosso Labs API

The Laravel 13 JSON API half of the repo. Conventions, the type pipeline and how to run and test it are in the
repo-root [CLAUDE.md](../CLAUDE.md); Laravel Boost's guidelines are in [AGENTS.md](AGENTS.md).

```bash
composer test                                                                   # SQLite
DB_HOST=127.0.0.1 DB_USERNAME=postgres DB_PASSWORD=postgres composer test:pgsql # Postgres
php artisan scramble:clear && php artisan scramble:export && npm run apigen     # contract → client types
```
