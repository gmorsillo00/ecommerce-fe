/**
 * Configurazione del browser. File di **cablaggio**: non modificare senza segnalarlo.
 *
 * `API_BASE_URL` resta vuoto nel browser: le chiamate partono relative (`/api/v1/...`) verso
 * la stessa origine e il server Express dell'SSR le inoltra al backend. Un solo origin
 * significa nessun CORS e nessun indirizzo del backend compilato nel bundle.
 */
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  provideClientHydration,
  withEventReplay,
  withIncrementalHydration,
} from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './core/http/auth.interceptor';
import { cartTokenInterceptor } from './core/http/cart-token.interceptor';
import { errorInterceptor } from './core/http/error.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
    ),
    provideHttpClient(
      withFetch(),
      // L'ordine conta: i token vengono aggiunti prima che l'interceptor degli errori
      // valuti la risposta (serve per il retry dopo il refresh del token).
      withInterceptors([cartTokenInterceptor, authInterceptor, errorInterceptor]),
    ),
    provideClientHydration(withEventReplay(), withIncrementalHydration()),
  ],
};
