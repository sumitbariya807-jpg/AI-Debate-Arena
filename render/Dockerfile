# All-in-one image for single-service hosts such as Render's free tier:
# nginx (static app + /api and /ws proxy) + backend + code runner in one
# container, served from ONE origin. MongoDB is external (e.g. Atlas).
# Build context: repository root.   docker build -f render/Dockerfile .
#
# The regular Docker Compose / Caddy setup does NOT use this file.

# ---- frontend build (same-origin API: "/")
FROM node:20-alpine AS web
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_CONTACT_EMAIL=
ENV VITE_API_BASE_URL=/ VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL
RUN npm run build

# ---- backend production dependencies
FROM node:20-alpine AS api
WORKDIR /srv/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
COPY backend/scripts ./scripts

# ---- runtime
FROM node:20-alpine
# nginx + su-exec (drop privileges) + the code runner's languages
RUN apk add --no-cache nginx su-exec python3 build-base openjdk17-jdk \
 && adduser -D -H -u 10002 sandbox \
 && rm -f /etc/nginx/http.d/default.conf
ENV PATH="/usr/lib/jvm/default-jvm/bin:${PATH}" NODE_ENV=production
COPY --from=api /srv/backend /srv/backend
COPY runner/package.json /srv/runner/package.json
COPY runner/src /srv/runner/src
COPY runner/test /srv/runner/test
COPY --from=web /app/dist /srv/web
COPY render/nginx.conf /srv/nginx.conf.in
COPY render/start.sh /srv/start.sh
# Strip Windows line endings (if built from a Windows checkout) and make executable
RUN sed -i 's/\r$//' /srv/start.sh /srv/nginx.conf.in && chmod 755 /srv/start.sh && chown -R node:node /srv/backend
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 CMD wget -qO- "http://127.0.0.1:${PORT:-10000}/health" >/dev/null || exit 1
CMD ["/srv/start.sh"]
