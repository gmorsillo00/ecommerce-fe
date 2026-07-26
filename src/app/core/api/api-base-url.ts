import { InjectionToken } from '@angular/core';

/**
 * Prefisso da mettere davanti ai path dell'API.
 *
 * - **Browser**: stringa vuota. Le richieste partono relative (`/api/v1/...`) verso la
 *   stessa origine; il server Express dell'SSR le inoltra al backend. Nessun CORS,
 *   nessun indirizzo del backend compilato nel bundle.
 * - **Server (SSR)**: sovrascritto in `app.config.server.ts` con `API_URL_INTERNAL`
 *   (es. `http://api:8000`), perché sul server le URL relative non esistono.
 */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => '',
});

/** Prefisso comune di tutti gli endpoint versionati. */
export const API_V1 = '/api/v1';
