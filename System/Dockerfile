FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat

FROM base AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/adapt-ipaas/package.json ./apps/adapt-ipaas/package.json
COPY apps/ihomis/package.json ./apps/ihomis/package.json
COPY apps/wah-hospital/package.json ./apps/wah-hospital/package.json
COPY packages/shared/package.json ./packages/shared/package.json

RUN npm ci

FROM base AS builder
WORKDIR /app
ARG APP_NAME=adapt-ipaas

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json turbo.json ./
COPY apps/${APP_NAME} ./apps/${APP_NAME}

ENV NEXT_TELEMETRY_DISABLED=1
RUN npx turbo run build --filter=${APP_NAME}

FROM base AS runner
WORKDIR /app
ARG APP_NAME=adapt-ipaas
ENV APP_NAME=${APP_NAME}

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP_NAME}/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP_NAME}/.next/static ./apps/${APP_NAME}/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP_NAME}/public ./apps/${APP_NAME}/public

USER nextjs
EXPOSE 3000

CMD ["sh", "-c", "node apps/${APP_NAME}/server.js"]
