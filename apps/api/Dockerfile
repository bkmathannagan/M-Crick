FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/cricket-engine/package.json ./packages/cricket-engine/
COPY apps/api/package.json ./apps/api/
RUN pnpm install --frozen-lockfile --filter @m-crick/api...

FROM deps AS builder
COPY packages/cricket-engine ./packages/cricket-engine
COPY apps/api ./apps/api
RUN pnpm --filter @m-crick/cricket-engine build && pnpm --filter @m-crick/api build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/cricket-engine ./packages/cricket-engine
COPY --from=builder /app/apps/api ./apps/api
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "dist/server.js"]
