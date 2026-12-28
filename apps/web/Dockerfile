FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/cricket-engine/package.json ./packages/cricket-engine/
COPY apps/web/package.json ./apps/web/
RUN pnpm install --frozen-lockfile --filter @m-crick/web...

FROM deps AS builder
COPY packages/cricket-engine ./packages/cricket-engine
COPY apps/web ./apps/web
RUN pnpm --filter @m-crick/cricket-engine build && pnpm --filter @m-crick/web build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
