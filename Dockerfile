# Imagem do app (Next.js standalone, porta 3000).
# O último estágio (runner) é o padrão: é o que o Dokploy publica.

FROM node:22-alpine AS deps
WORKDIR /app
# O postinstall roda "prisma generate", que precisa do schema.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

# Imagem só para migrations e seed em produção (feito pelo dono, nunca no start do app):
#   docker run --rm -e DATABASE_URL=... reforma-facil-migrate                    (migrations)
#   docker run --rm -e DATABASE_URL=... -e OWNER_EMAIL_1=... reforma-facil-migrate npx prisma db seed
FROM node:22-alpine AS migrate
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
# O seed usa o código do app (donos e segmentos) e o Prisma Client gerado.
COPY --from=builder /app/src ./src
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Logos, ícones do app e o service worker (/sw.js): o standalone não inclui public/.
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
