/**
 * Configurazione del rendering server-side.
 *
 * Sul server le richieste HTTP non possono essere relative: servono URL assolute.
 * `API_URL_INTERNAL` punta al backend dentro la rete dei container (`http://api:8000`),
 * mentre nel browser resta l'origine del sito (proxy dell'SSR).
 */
import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';

import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { API_BASE_URL } from './core/api/api-base-url';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    {
      provide: API_BASE_URL,
      useValue: process.env['API_URL_INTERNAL'] ?? 'http://localhost:8000',
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
