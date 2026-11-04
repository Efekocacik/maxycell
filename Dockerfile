# syntax=docker/dockerfile:1.7
#
# Maxycell vitrini için üretim imajı (Node 24: kilit dosyası npm 11 ile üretildi, CI de Node 24). Next.js "standalone" çıktısı: küçük, tek süreçli bir Node sunucusu.
#
#   docker compose up -d --build        (önerilen: docker-compose.yml, HTTPS için Caddy ile birlikte)
#
# Derleme sırasında gizli değerler (WOO_URL, COMPANY_*) BuildKit "secret" ile okunur ve imaja YAZILMAZ.
# Çalışma zamanı ayarları (ORDER_COOKIE_SECRET, HEALTH_TOKEN …) imajda değil, ortamda verilir.

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_STANDALONE=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Herkese açık derleme değerleri: site adresi, kargo ücretleri.
RUN cp deploy/production.env .env.production
# Gizli derleme değerleri (mağaza adresi, şirket bilgileri): .env.production.local dosyası, imaja kalıcı girmez.
RUN --mount=type=secret,id=prodenv,target=/app/.env.production.local \
    npm run build
# Next's file tracer copies only part of the iyzico SDK into the standalone output; add the complete tree and prove it loads.
RUN node --input-type=module -e "import('./scripts/iyzipay-bundle.mjs').then(async (m) => { m.installIyzipayTree('.next/standalone/node_modules'); console.log(m.smokeIyzipay('.next/standalone')); })"

FROM node:24-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000 NEXT_TELEMETRY_DISABLED=1 DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Docker, HOSTNAME'i kapsayıcı kimliğine ayarlar; Next o adrese bağlanırsa 127.0.0.1 çalışmaz. Açıkça 0.0.0.0 verilir.
CMD ["sh", "-c", "HOSTNAME=0.0.0.0 exec node server.js"]
