# syntax=docker/dockerfile:1
# ─────────────────────────────────────────────────────────────────────────────
# WEB — Angular 22 con rendering server-side (SSR)
#
# Tre stage:
#   builder → toolchain completa (devDependencies) + `npm run build`
#   deps    → solo le dipendenze di produzione, senza toolchain
#   runtime → node:24-alpine, utente non-root, avvia il server SSR sulla 4000
#
# Nel bundle NON entra nessuna URL del backend: il browser chiama la propria
# origine (`/api/v1/...`) e il server Express di `src/server.ts` inoltra a
# API_URL_INTERNAL (variabile di runtime, per default http://api:8000).
# Di conseguenza l'immagine è la stessa in sviluppo e in produzione.
# ─────────────────────────────────────────────────────────────────────────────

# ───────────────────────────── stage 1: builder ──────────────────────────────
FROM docker.io/library/node:24-alpine AS builder

ENV NODE_ENV=development \
    CI=true

WORKDIR /build

# Prima il manifest: `npm ci` si rifà solo se cambiano package.json/package-lock.json.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Poi il codice sorgente (cambia a ogni commit).
COPY tsconfig.json tsconfig.app.json angular.json .postcssrc.json ./
COPY public ./public
COPY src ./src

# `ng build` usa la configurazione `production` per default (vedi angular.json)
# e produce dist/storefront/{browser,server}.
RUN npm run build \
 && test -f dist/storefront/server/server.mjs \
 && echo "build SSR presente: dist/storefront/server/server.mjs"

# ────────────────────── stage 2: dipendenze di runtime ───────────────────────
# Separato dal builder così l'immagine finale non vede mai le devDependencies
# (Angular CLI, TypeScript, Tailwind, vitest: ~500 MB inutili a runtime).
FROM docker.io/library/node:24-alpine AS deps

ENV NODE_ENV=production \
    CI=true

WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && npm cache clean --force

# ───────────────────────────── stage 3: runtime ──────────────────────────────
FROM docker.io/library/node:24-alpine AS runtime

ENV NODE_ENV=production \
    PORT=4000 \
    API_URL_INTERNAL=http://api:8000 \
    TZ=Europe/Rome

# Compose passa PUBLIC_API_URL come build arg: dichiarato (con default vuoto, così
# `podman build` senza --build-arg non emette avvisi) solo per non farlo risultare
# "unconsumed". Non serve alla build: il proxy SSR rende superflua qualunque URL
# dell'API compilata nel bundle.
ARG PUBLIC_API_URL=""

# ⚠️ Il controllo dell'host dell'SSR (@angular/ssr) usa `security.allowedHosts` di
# angular.json, che è configurazione di BUILD: se la lista è vuota il server
# risponde 400 a qualunque richiesta. Deve contenere almeno "localhost" e
# "127.0.0.1" (o "*" in sviluppo). Vedi README, sezione "Problemi noti".

WORKDIR /app

# `node` (uid 1000) esiste già nell'immagine ufficiale: nessun utente da creare.
COPY --from=deps  --chown=node:node /build/node_modules ./node_modules
COPY --from=builder --chown=node:node /build/dist ./dist
COPY --chown=node:node package.json ./

USER node

EXPOSE 4000

# Healthcheck reale: una GET sulla home, che passa dal rendering Angular.
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=12 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

# Server SSR + proxy verso l'API. Node è PID 1: riceve SIGTERM e chiude pulito.
CMD ["node", "dist/storefront/server/server.mjs"]
