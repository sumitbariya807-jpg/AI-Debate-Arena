FROM node:20-alpine
# Language toolchains: Python 3, C/C++ (gcc/g++), Java 17 (JDK)
RUN apk add --no-cache python3 build-base openjdk17-jdk \
 && adduser -D -H -u 10001 runner
ENV PATH="/usr/lib/jvm/default-jvm/bin:${PATH}"
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY test ./test
ENV NODE_ENV=production PORT=4000 RUNNER_TMP=/tmp
USER runner
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:4000/health >/dev/null || exit 1
CMD ["node", "src/server.js"]
