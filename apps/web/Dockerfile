FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

# --- Dependencies ---
FROM base AS deps
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/api/package.json packages/api/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/email/package.json packages/email/package.json
COPY apps/docs/package.json apps/docs/package.json
RUN pnpm install --frozen-lockfile

# --- Build ---
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=deps /app/packages/db/node_modules ./packages/db/node_modules
COPY --from=deps /app/packages/api/node_modules ./packages/api/node_modules
COPY --from=deps /app/packages/config/node_modules ./packages/config/node_modules
COPY --from=deps /app/packages/email/node_modules ./packages/email/node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
# UI language is inlined at build time (NEXT_PUBLIC_*). Build with
#   --build-arg NEXT_PUBLIC_OPENVPM_LANGUAGE=ja  for the Japanese UI.
ARG NEXT_PUBLIC_OPENVPM_LANGUAGE=en
ENV NEXT_PUBLIC_OPENVPM_LANGUAGE=$NEXT_PUBLIC_OPENVPM_LANGUAGE
# Optional: serve from a sub-path (e.g. /openvpm) and show shared sample-clinic
# logins on the sign-in page ("label|email|password;..."). Both empty by default.
ARG NEXT_PUBLIC_BASE_PATH=
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH
ARG NEXT_PUBLIC_SAMPLE_LOGINS=
ENV NEXT_PUBLIC_SAMPLE_LOGINS=$NEXT_PUBLIC_SAMPLE_LOGINS
RUN pnpm build --filter=@openpims/web

# --- Runner ---
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "apps/web/server.js"]
