# ---- build ----
FROM node:20-alpine AS build
WORKDIR /app

# Vite inlines VITE_* variables at BUILD time, so they must be build args
# (setting them at container runtime has no effect).
ARG VITE_API_BASE_URL=http://localhost:3001
ARG VITE_WS_BASE_URL=ws://localhost:3001
# Shown on the Privacy/Terms pages (optional)
ARG VITE_CONTACT_EMAIL=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_WS_BASE_URL=$VITE_WS_BASE_URL \
    VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- serve ----
FROM nginx:1.27-alpine
# The official image fills ${VAR}s in /etc/nginx/templates/*.template at start-up
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
ENV CSP_CONNECT_SRC="http://localhost:3001 ws://localhost:3001"
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
