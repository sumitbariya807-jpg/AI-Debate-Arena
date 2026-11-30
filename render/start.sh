#!/bin/sh
# Starts the three processes of the all-in-one image and stops the container
# if any of them dies (the host then restarts it).
#   runner  - root-owned process on loopback; each submission runs as the
#             unprivileged "sandbox" user with an EMPTY environment, so it
#             can't see the database URL, JWT secret, API keys or runner
#             token, and can't signal the runner, backend or nginx
#   backend - user "node": the API, on 127.0.0.1:3001
#   nginx   - serves the app on $PORT and proxies /api and /ws
set -eu

PORT="${PORT:-10000}"
# The public address Render gives the service (https://name.onrender.com)
PUBLIC_URL="${PUBLIC_APP_URL:-${RENDER_EXTERNAL_URL:-http://localhost:${PORT}}}"

# Internal secret between backend and runner; never leaves the container
RUNNER_TOKEN="${RUNNER_TOKEN:-$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')}"

: "${MONGODB_URI:?Set MONGODB_URI (e.g. your MongoDB Atlas connection string)}"
: "${JWT_SECRET:?Set JWT_SECRET (Render can generate it)}"

sed "s/__PORT__/${PORT}/" /srv/nginx.conf.in > /etc/nginx/http.d/app.conf
nginx -t -q

# 1. code runner: minimal environment, loopback only; submissions run as "sandbox"
env -i \
  PATH="/usr/lib/jvm/default-jvm/bin:/usr/local/bin:/usr/bin:/bin" \
  HOME=/tmp RUNNER_TMP=/tmp PORT=4000 \
  RUNNER_TOKEN="$RUNNER_TOKEN" RUNNER_CONCURRENCY="${RUNNER_CONCURRENCY:-1}"   RUNNER_RUN_AS=sandbox RUNNER_RUN_AS_UID="$(id -u sandbox)" \
  node /srv/runner/src/server.js &
RUNNER_PID=$!

# 2. backend: its own user; public URL drives CORS, cookies and email links
cd /srv/backend
CORS_ORIGIN="${CORS_ORIGIN:-$PUBLIC_URL}" \
PUBLIC_APP_URL="$PUBLIC_URL" \
RUNNER_URL="http://127.0.0.1:4000" RUNNER_TOKEN="$RUNNER_TOKEN" \
PORT=3001 \
  su-exec node node src/index.js &
BACKEND_PID=$!

# 3. nginx in the foreground of this script's watch loop
nginx -g 'daemon off;' &
NGINX_PID=$!

echo "all-in-one: nginx on :${PORT}, backend :3001, runner :4000, public URL ${PUBLIC_URL}"
trap 'kill $RUNNER_PID $BACKEND_PID $NGINX_PID 2>/dev/null; exit 0' TERM INT

# Exit (so the platform restarts us) as soon as any process stops, saying which
while :; do
  for pair in "runner:$RUNNER_PID" "backend:$BACKEND_PID" "nginx:$NGINX_PID"; do
    name=${pair%%:*}; pid=${pair##*:}
    if ! kill -0 "$pid" 2>/dev/null; then
      wait "$pid" 2>/dev/null; code=$?
      echo "[all-in-one] $name exited with code $code; stopping container" >&2
      kill $RUNNER_PID $BACKEND_PID $NGINX_PID 2>/dev/null || true
      exit 1
    fi
  done
  sleep 5
done
