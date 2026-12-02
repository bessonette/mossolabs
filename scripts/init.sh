#!/bin/bash
# Rename the template's placeholder identity (Acme / acme) to your project's, once, right after
# creating a repo from the template:
#
#   scripts/init.sh "Northwind Portal"            # slug derived: northwind-portal
#   scripts/init.sh "Northwind Portal" northwind  # explicit slug
#
# What changes (every tracked text file, plus server/.env if present):
#   Acme            -> the name          (app name, page titles, Bruno collection, devcontainer)
#   acme_           -> <slug with _>_    (database names: acme_dev / acme_test -> northwind_dev / northwind_test)
#   acme            -> the slug          (hostnames acme.localhost, package names, seeded
#                                         emails @acme.example, Zevo slug, DB name)
# and files whose name contains "acme" are renamed. Then, if dependencies are installed, the
# contract is regenerated (api.json -> schema.d.ts -> bruno/api) so the API title follows.
#
# Safe to inspect first: run with DRY_RUN=1 to list the files that would change.
set -euo pipefail
cd "$(dirname "$0")/.."

NAME=${1:?usage: scripts/init.sh "Project Name" [slug]}
SLUG=${2:-$(printf '%s' "$NAME" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g')}
if ! [[ $SLUG =~ ^[a-z][a-z0-9-]*$ ]]; then
  echo "slug must be lower-case letters, digits and hyphens, starting with a letter (got '$SLUG')" >&2
  exit 2
fi
if [ "$SLUG" = acme ]; then echo "slug is already 'acme'" >&2; exit 2; fi
DB=${SLUG//-/_}

# Tracked text files, minus generated output (regenerated below) and lockfiles' integrity data
# (names inside lockfiles are fine to rewrite).
mapfile -t FILES < <(git ls-files -co --exclude-standard \
  | grep -vE '(^|/)(node_modules|vendor)/|^bruno/api/|schema\.d\.ts$|^server/api\.json$|^scripts/init\.sh$|\.(png|jpe?g|gif|ico|webp|woff2?|sqlite)$' \
  | while read -r f; do [ -f "$f" ] && grep -Iq . "$f" 2>/dev/null && grep -qi acme "$f" && echo "$f"; done)
[ -f server/.env ] && grep -qi acme server/.env && FILES+=(server/.env)

echo "Renaming Acme -> \"$NAME\", acme -> $SLUG, acme_ -> ${DB}_ in ${#FILES[@]} files"
if [ -n "${DRY_RUN:-}" ]; then printf '  %s\n' "${FILES[@]}"; exit 0; fi

export NAME SLUG DB
for f in "${FILES[@]}"; do
  # dotenv values with spaces must be quoted: APP_NAME=Acme (an older .env) -> APP_NAME="Name".
  case $f in *.env|*.env.*) perl -pi -e 's/^APP_NAME=Acme$/APP_NAME="Acme"/' "$f" ;; esac
  perl -pi -e 's/acme_/$ENV{DB}_/g; s/\bAcme\b/$ENV{NAME}/g; s/acme/$ENV{SLUG}/g' "$f"
done

# Files and directories named after the placeholder (e.g. bruno/environments/acme.bru).
{ git ls-files -co --exclude-standard | grep -i acme | grep -vE '(^|/)(node_modules|vendor)/' || true; } | while read -r f; do
  new=${f//acme/$SLUG}
  mkdir -p "$(dirname "$new")"
  git mv -k "$f" "$new" 2>/dev/null || mv "$f" "$new"
  echo "  renamed $f -> $new"
done

# Regenerate the contract so the OpenAPI title and the generated files carry the new name.
if [ -d server/vendor ] && [ -d node_modules ]; then
  (cd server && php artisan scramble:clear >/dev/null && php artisan scramble:export && npm run --silent apigen)
  npm run --silent bruno:gen
else
  echo "Dependencies not installed: after installing, run the pipeline in CLAUDE.md (scramble:export, apigen, bruno:gen)."
fi

echo
echo "Done. Left for you:"
echo "  - README.md: replace the template intro with your project's"
echo "  - CLAUDE.md: fill in the \"Product rules\" section as the app grows"
echo "  - Laravel Cloud hostnames (client/deploy/build.sh examples use api.$SLUG.example)"
echo "  - if the database was already migrated, re-run: cd server && php artisan migrate:fresh --seed"
echo "  - this script has done its job; delete it: git rm scripts/init.sh"
