# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

RUN addgroup --system --gid 1001 appgroup \
  && adduser --system --uid 1001 appuser

# Single self-contained ESM bundle — no node_modules required at runtime
COPY --from=builder --chown=appuser:appgroup /app/dist/server.mjs ./server.mjs

USER appuser

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/ping || exit 1

CMD ["node", "server.mjs"]
