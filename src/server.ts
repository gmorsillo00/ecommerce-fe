/**
 * Server Express che serve l'app Angular con rendering server-side **e** fa da proxy
 * verso l'API.
 *
 * Perché il proxy: così il browser chiama sempre la propria origine (`/api/v1/...`),
 * quindi niente CORS, niente indirizzo del backend compilato dentro il bundle e i cookie
 * HttpOnly funzionano senza `SameSite=None`. Dentro la rete dei container il proxy inoltra
 * a `API_URL_INTERNAL` (per default `http://api:8000`).
 */
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');
const apiTarget = (process.env['API_URL_INTERNAL'] ?? 'http://localhost:8000').replace(/\/$/, '');

const app = express();
const angularApp = new AngularNodeAppEngine();

/** Header che non vanno inoltrati: li ricalcola il fetch, o riguardano solo l'hop precedente. */
const HOP_BY_HOP = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'proxy-authorization',
  'proxy-authenticate',
  'te',
  'trailer',
  'content-length',
]);

/**
 * Proxy minimale per `/api/**`, scritto a mano con `fetch` (Node 24) per non aggiungere
 * dipendenze. Inoltra metodo, header, corpo e cookie in entrambe le direzioni.
 */
app.use('/api', (req, res) => {
  const url = `${apiTarget}/api${req.url}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined || HOP_BY_HOP.has(key.toLowerCase())) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : String(value));
  }
  headers.set('x-forwarded-for', req.socket.remoteAddress ?? '');
  headers.set('x-forwarded-proto', req.protocol);

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';

  fetch(url, {
    method: req.method,
    headers,
    // `duplex: 'half'` è obbligatorio quando il corpo è uno stream.
    body: hasBody ? (req as unknown as ReadableStream) : undefined,
    ...(hasBody ? { duplex: 'half' } : {}),
    redirect: 'manual',
  } as RequestInit)
    .then(async (upstream) => {
      res.status(upstream.status);
      upstream.headers.forEach((value, key) => {
        if (HOP_BY_HOP.has(key.toLowerCase()) || key.toLowerCase() === 'content-encoding') return;
        if (key.toLowerCase() === 'set-cookie') return; // gestito sotto, può essere multiplo
        res.setHeader(key, value);
      });
      const cookies = upstream.headers.getSetCookie?.() ?? [];
      if (cookies.length) res.setHeader('set-cookie', cookies);
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.end(buffer);
    })
    .catch((error: unknown) => {
      console.error(`[proxy] ${req.method} ${url} →`, error);
      res.status(502).json({
        error: { code: 'UPSTREAM_UNAVAILABLE', message: 'Il servizio API non è raggiungibile.' },
      });
    });
});

/** File statici del bundle browser (hashati: cache lunga). */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/** Tutto il resto: rendering Angular. */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] ?? 4000);
  app.listen(port, () => {
    console.log(`SSR in ascolto su http://localhost:${port} — API proxy → ${apiTarget}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
