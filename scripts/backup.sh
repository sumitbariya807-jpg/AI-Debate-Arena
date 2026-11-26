#!/bin/sh
# Backs up the Docker Compose MongoDB to backups/<timestamp>.archive.gz and
# keeps the newest $KEEP backups (default 14). Run from the repo root:
#   sh scripts/backup.sh
# Schedule it with cron, e.g. daily at 02:00:
#   0 2 * * * cd /path/to/AI-Debate-Arena && sh scripts/backup.sh >> backups/backup.log 2>&1
set -eu
KEEP="${KEEP:-14}"
DB="${DB:-ai_debate_arena}"
mkdir -p backups
out="backups/$(date +%Y%m%d-%H%M%S).archive.gz"
docker compose exec -T mongo mongodump --quiet --db "$DB" --archive --gzip > "$out"
if [ ! -s "$out" ]; then
  echo "Backup failed: $out is empty" >&2
  rm -f "$out"
  exit 1
fi
echo "Saved $out ($(wc -c < "$out") bytes)"
# Prune old backups
ls -1t backups/*.archive.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | while read -r f; do rm -f "$f"; echo "Removed old $f"; done
