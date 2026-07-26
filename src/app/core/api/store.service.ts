/**
 * Impostazioni del negozio e stato del servizio.
 *
 * `settings()` è memoizzata: header, footer e checkout la leggono tutti e non deve
 * generare tre richieste (né tre voci nella transfer cache dell'SSR).
 */
import { Injectable } from '@angular/core';
import { Observable, catchError, shareReplay, throwError } from 'rxjs';

import { BaseApi } from './base-api.service';
import type { HealthResponse, StoreSettings } from './models';
import { silentErrors } from '../utils/http-context';

@Injectable({ providedIn: 'root' })
export class StoreApi extends BaseApi {
  private settingsCache: Observable<StoreSettings> | null = null;

  /** `GET /api/v1/store/settings` — memoizzata per la durata dell'applicazione. */
  settings(): Observable<StoreSettings> {
    if (!this.settingsCache) {
      this.settingsCache = this.http
        .get<StoreSettings>(this.url('/store/settings'), { context: silentErrors() })
        .pipe(
          shareReplay({ bufferSize: 1, refCount: false }),
          // In caso di errore la cache si svuota: la prossima lettura ritenta invece di
          // restituire per sempre lo stesso fallimento.
          catchError((error: unknown) => {
            this.settingsCache = null;
            return throwError(() => error);
          }),
        );
    }
    return this.settingsCache;
  }

  /** `GET /health` — fuori dal prefisso versionato. */
  health(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(this.rootUrl('/health'), { context: silentErrors() });
  }
}
