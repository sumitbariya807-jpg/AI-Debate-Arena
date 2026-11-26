#!/bin/sh
# Restores a backup made by scripts/backup.sh into the Docker Compose MongoDB.
# THIS REPLACES the current data in that database.
#   sh scripts/restore.sh backups/20261124-020000.archive.gz
set -eu
file="${1:-}"
DB="${DB:-ai_debate_arena}"
if [ -z "$file" ] || [ ! -s "$file" ]; then
  echo "Usage: sh scripts/restore.sh <backup.archive.gz>" >&2
  exit 1
fi
printf 'This will replace the "%s" database with %s. Type yes to continue: ' "$DB" "$file"
read -r answer
[ "$answer" = "yes" ] || { echo "Cancelled."; exit 1; }
docker compose exec -T mongo mongorestore --quiet --drop --nsInclude="$DB.*" --archive --gzip < "$file"
echo "Restored $file"
