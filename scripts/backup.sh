#!/bin/sh
# Backs up the Docker Compose MongoDB to backups/<timestamp>.archive.gz,
# optionally copies it off this machine, and keeps the newest $KEEP locally.
#   sh scripts/backup.sh
#
# Settings (environment or the root .env):
#   KEEP=14                    local copies to keep
#   COMPOSE="docker compose -f docker-compose.yml -f docker-compose.prod.yml"   for production
#   MONGO_ROOT_USER / MONGO_ROOT_PASSWORD   when MongoDB requires a login (production)
#   BACKUP_UPLOAD_CMD          run after each backup; {} is replaced by the file path. Examples:
#       rclone copy {} gdrive:ada-backups          (Google Drive, S3, OneDrive… via rclone)
#       aws s3 cp {} s3://my-bucket/ada/
#       scp {} backup@otherhost:/srv/backups/
#
# Schedule daily with cron, e.g. at 02:00:
#   0 2 * * * cd /path/to/AI-Debate-Arena && sh scripts/backup.sh >> backups/backup.log 2>&1
set -eu
[ -f .env ] && set -a && . ./.env && set +a
KEEP="${KEEP:-14}"
DB="${DB:-ai_debate_arena}"
COMPOSE="${COMPOSE:-docker compose}"
AUTH=""
if [ -n "${MONGO_ROOT_PASSWORD:-}" ]; then
  AUTH="--username ${MONGO_ROOT_USER:-ada} --password ${MONGO_ROOT_PASSWORD} --authenticationDatabase admin"
fi

mkdir -p backups
out="backups/$(date +%Y%m%d-%H%M%S).archive.gz"
# shellcheck disable=SC2086
$COMPOSE exec -T mongo mongodump --quiet $AUTH --db "$DB" --archive --gzip > "$out"
if [ ! -s "$out" ]; then
  echo "Backup failed: $out is empty" >&2
  rm -f "$out"
  exit 1
fi
echo "Saved $out ($(wc -c < "$out") bytes)"

if [ -n "${BACKUP_UPLOAD_CMD:-}" ]; then
  cmd=$(printf '%s' "$BACKUP_UPLOAD_CMD" | sed "s|{}|$out|g")
  if sh -c "$cmd"; then echo "Uploaded off-site: $cmd"; else echo "Off-site upload FAILED: $cmd" >&2; exit 2; fi
else
  echo "Note: BACKUP_UPLOAD_CMD is not set, so this backup is only on this machine."
fi

# Prune old local backups
ls -1t backups/*.archive.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | while read -r f; do rm -f "$f"; echo "Removed old $f"; done
