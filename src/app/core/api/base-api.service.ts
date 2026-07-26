/**
 * Base comune dei servizi API.
 *
 * Costruisce le URL sempre come `API_BASE_URL + API_V1 + path`:
 * - nel browser `API_BASE_URL` è `''` ⇒ richieste relative alla stessa origine (niente CORS,
 *   nessun indirizzo del backend nel bundle, cookie HttpOnly funzionanti);
 * - sul server è assoluto (`http://api:8000`) perché in SSR le URL relative non esistono.
 *
 * Il meccanismo non si aggira: nessun servizio scrive un'URL a mano.
 */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject } from '@angular/core';

import { API_BASE_URL, API_V1 } from './api-base-url';
import type { QueryParams } from '../utils/types';

export abstract class BaseApi {
  protected readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  /** Path relativo a `/api/v1` (es. `/products/sneaker-alba`). */
  protected url(path: string): string {
    return `${this.baseUrl}${API_V1}${path}`;
  }

  /** Path fuori dal prefisso versionato (solo `/health`). */
  protected rootUrl(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  /**
   * Query string dai soli valori significativi: `undefined`, `null` e `''` vengono scartati
   * così l'URL non si riempie di `&q=&sort=` e la transfer cache dell'SSR fa centro.
   */
  protected params(query?: QueryParams): HttpParams {
    let params = new HttpParams();
    if (!query) return params;
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      params = params.set(key, String(value));
    }
    return params;
  }
}
