#!/usr/bin/env bash
# Applies all migrations to a throwaway Postgres (Docker) and runs the RLS tests.
# Usage: scripts/test-db.sh [last_migration_prefix]   e.g. 0006 to test without 0007
set -euo pipefail
cd "$(dirname "$0")/.."
UNTIL="${1:-9999}"
NAME="alpha-shield-db-test-$$"
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=test postgres:15-alpine >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
until docker exec "$NAME" pg_isready -U postgres -q; do sleep 1; done
sleep 1
run() { docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
run < tests/db/supabase-stub.sql
for file in migrations/*.sql; do
  prefix="$(basename "$file" | cut -c1-4)"
  [[ "$prefix" > "$UNTIL" ]] && continue
  echo "Applying $(basename "$file")"
  run < "$file"
done
run < tests/db/threat_indicators_rls.sql
echo "All database security tests passed."
