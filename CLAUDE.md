# CLAUDE.md — ecommerce-fe

> Storefront Angular (brand "Aurelia") con SSR: frontend del backend `ecommerce-be`.

## Cos'è

Frontend e-commerce di un negozio di pelletteria di fascia alta ("Aurelia").
È il client web del backend `ecommerce-be` (FastAPI + PostgreSQL): catalogo,
carrello, checkout, area account cliente e area admin (dashboard, ordini,
prodotti, clienti). URL in italiano (`/catalogo`, `/prodotto/:slug`,
`/carrello`, `/checkout`) per esperienza d'uso e SEO. Rendering server-side
(SSR) con un server Express che funge anche da proxy verso l'API.

Il server Express (`src/server.ts`) inoltra `/api/**` al backend, quindi nel
bundle del browser **non c'è nessuna URL del backend**: il browser chiama la
propria origine (`/api/v1/...`), niente CORS, cookie HttpOnly funzionanti.

## Stack

- **Angular 22** zoneless (standalone components, lazy routes, Signals per lo
  state) + **SSR** (`@angular/ssr`) servito da **Express 5**.
- **TypeScript** ~6.0. Stato applicativo in `*.store.ts` basati su Signals.
- **Tailwind CSS 4** in configurazione CSS-first (via PostCSS,
  `@tailwindcss/postcss`): tema unico in `src/styles.css`, i componenti usano
  solo i token semantici definiti lì (mai colori grezzi / `bg-[#hex]`).
- **Vitest 4** per i test unitari (builder `@angular/build:unit-test`).
- **Node 24** a runtime (immagine Docker), **npm 11.16.0** (`packageManager`).
- Build e dev server: `@angular/build` (`@angular/build:application`).

## Sviluppo locale

Serve il backend `ecommerce-be` in ascolto su `:8000` (vedi il suo CLAUDE.md).

```bash
npm install                 # o npm ci da package-lock.json
npm start                   # ng serve → http://localhost:4200 (defaultConfiguration: development)
npm run build               # ng build → dist/storefront/{browser,server} (default: production)
npm run watch               # build in watch, configurazione development
npm test                    # ng test (Vitest)
npm run serve:ssr:storefront # avvia l'SSR buildato: node dist/storefront/server/server.mjs
```

- `npm start` usa `proxy.conf.json`: inoltra `/api` → `http://localhost:8000`
  (il backend locale). In dev l'app gira sulla 4200, l'SSR buildato sulla 4000.
- Test e2e: non configurati (da chiarire se/quali servono).

Variabili d'ambiente (**solo nomi**, niente valori qui — i valori stanno fuori
dal repo):

- `API_URL_INTERNAL` — URL del backend lato server/SSR e per il proxy di
  `src/server.ts` (default `http://localhost:8000` in locale, `http://api:8000`
  nella rete dei container). È l'unico aggancio al backend `ecommerce-be`.
- `PORT` — porta del server SSR (default 4000).
- `NODE_ENV`, `TZ` — ambiente e timezone (immagine: `TZ=Europe/Rome`).
- `PUBLIC_API_URL` — build arg del Dockerfile, dichiarato ma **non usato** (il
  proxy SSR rende superflua qualunque URL dell'API compilata nel bundle).
- In sviluppo il backend si configura via `proxy.conf.json`, non via env.

## Struttura del repo

- `src/app/core/` — fondamenta: `api/` (service HTTP, `api-base-url.ts`,
  `base-api.service.ts`), `http/` (interceptor auth/cart-token/error),
  `auth/` (guards), `layout/` (header, footer, cart-drawer…), `state/` (store a
  Signals: auth, cart, theme, toast), `platform/`, `utils/`.
- `src/app/features/` — un modulo per dominio (`account`, `admin`, `auth`,
  `cart`, `catalog`, `checkout`), ciascuno con `pages/`, `components/` e il
  proprio `*.store.ts`.
- `src/app/shared/ui/` — design system: ~27 componenti UI riusabili
  (button, dialog, table, toast, …).
- `src/app/app.routes.ts` — cablaggio delle rotte (lazy `loadComponent`). File
  di wiring: una feature segnala la rotta che serve, non lo riscrive a piacere.
- `src/server.ts` — server Express: SSR Angular + proxy manuale `/api` → backend.
- `src/styles.css` — unico file di tema (token Tailwind CSS 4).
- `public/` — asset statici (favicon). `Dockerfile`, `angular.json`,
  `proxy.conf.json`, `tsconfig*.json`, `.postcssrc.json`, `.prettierrc`.

## Deploy

- **Dockerfile** multi-stage (`builder` → `deps` → `runtime`) su
  `node:24-alpine`, utente non-root (`node`), SSR in ascolto sulla **4000**,
  con `HEALTHCHECK` (GET sulla home). La stessa immagine vale in sviluppo e
  produzione: cambia solo `API_URL_INTERNAL` a runtime.
- `angular.json` → `security.allowedHosts` è configurazione di **build**: se il
  server SSR riceve un host non in lista risponde 400. Va aggiornata lì prima di
  esporre l'app su un nuovo hostname.
- Orchestrazione (compose / rete `api:8000`, reverse proxy, TLS): non presente
  in questo repo (da chiarire — probabilmente in `~/projects/personal/hetzner`).

## CI / versioning / branch

- **CI**: nessuna pipeline nel repo (nessun `.github/workflows`, nessun
  `bitbucket-pipelines.yml`) — da chiarire se aggiungerne una.
- **Branch**: attualmente solo `main`. Regola generale: lavorare su un branch
  dedicato, mai committare dritto su `main`; eseguire `npm test` e il lint
  (Prettier, `printWidth` 100, single quote) prima di proporre un commit.
- **Versioning**: `package.json` a `0.0.0` (nessuno schema di release definito).

## Contesto

- Remote: GitHub `gmorsillo00/ecommerce-fe` (`origin`); copia su Bitbucket `morsillo/personal-ecommerce-fe` come remote `bitbucket`, secondario.
- Parte dell'infrastruttura personale in `~/projects/personal/` (vedi il README lì).
- Backend abbinato: `ecommerce-be` (Bitbucket `morsillo/personal-ecommerce-be`),
  FastAPI + SQLModel + PostgreSQL, espone `/api/v1` sulla `:8000`.
- Segreti/credenziali: SOLO in `~/projects/personal/secrets/`, mai nel repo.
