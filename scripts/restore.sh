#!/bin/sh
# Restores a backup made by scripts/backup.sh into the Docker Compose MongoDB.
# THIS REPLACES the current data in that database.
#   sh scripts/restore.sh backups/20261124-020000.archive.gz
# Uses the same COMPOSE / MONGO_ROOT_USER / MONGO_ROOT_PASSWORD settings as backup.sh.
set -eu
[ -f .env ] && set -a && . ./.env && set +a
file="${1:-}"
DB="${DB:-ai_debate_arena}"
COMPOSE="${COMPOSE:-docker compose}"
AUTH=""
if [ -n "${MONGO_ROOT_PASSWORD:-}" ]; then
  AUTH="--username ${MONGO_ROOT_USER:-ada} --password ${MONGO_ROOT_PASSWORD} --authenticationDatabase admin"
fi
if [ -z "$file" ] || [ ! -s "$file" ]; then
  echo "Usage: sh scripts/restore.sh <backup.archive.gz>" >&2
  exit 1
fi
printf 'This will replace the "%s" database with %s. Type yes to continue: ' "$DB" "$file"
read -r answer
[ "$answer" = "yes" ] || { echo "Cancelled."; exit 1; }
# shellcheck disable=SC2086
$COMPOSE exec -T mongo mongorestore --quiet $AUTH --drop --nsInclude="$DB.*" --archive --gzip < "$file"
echo "Restored $file"
