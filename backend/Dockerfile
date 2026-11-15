FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

# Install exactly what the lockfile says, without dev dependencies
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

# Don't run as root
USER node

EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/index.js"]
