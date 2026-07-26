/**
 * Bearer token in uscita e recupero della sessione su 401.
 *
 * Come funziona il retry:
 * 1. la richiesta va in 401;
 * 2. si chiama `AuthStore.refreshOnce()`, che garantisce **un solo** `POST /auth/refresh`
 *    anche se venti richieste sono andate in 401 nello stesso istante: tutte si accodano
 *    sullo stesso flusso condiviso invece di scatenare venti refresh (che, con la rotazione
 *    dei refresh token, farebbe revocare l'intera famiglia e buttare fuori l'utente);
 * 3. al successo la richiesta viene ripetuta **una volta sola** con il token nuovo;
 * 4. se il refresh fallisce — o se anche il tentativo con il token nuovo torna 401 — si
 *    pulisce la sessione e si va su `/accedi`, conservando la pagina di partenza in `redirect`.
 *
 * Perché il retry non può ciclare: `next()` prosegue verso il **resto** della catena, non
 * la riesegue dall'inizio. Questo interceptor viene attraversato una volta per richiesta,
 * quindi esiste al massimo un tentativo aggiuntivo.
 *
 * Le chiamate di autenticazione (`login`, `register`, `refresh`, `logout`) sono escluse:
 * lì il 401 **è** la risposta, non un token scaduto.
 */
import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';

import { AuthStore } from '../state/auth.store';

const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'] as const;

function isAuthEndpoint(url: string): boolean {
  return NO_REFRESH_PATHS.some((path) => url.includes(path));
}

function withBearer<T>(req: HttpRequest<T>, token: string): HttpRequest<T> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthStore);
  const router = inject(Router);

  const token = auth.accessToken();
  const outgoing = token ? withBearer(req, token) : req;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      // Senza indizi di sessione (né refresh token né utente) non c'è nulla da rinnovare.
      if (isAuthEndpoint(req.url) || !auth.canRefresh()) {
        return throwError(() => error);
      }

      return auth.refreshOnce().pipe(
        switchMap((session) => next(withBearer(req, session.access_token))),
        catchError(() => {
          auth.clearSession();
          const redirect = router.url;
          void router.navigate(['/accedi'], {
            queryParams: redirect && redirect !== '/' ? { redirect } : undefined,
          });
          // Si rilancia l'errore **originale**: alla feature interessa il 401 che ha visto,
          // non il fallimento interno del refresh.
          return throwError(() => error);
        }),
      );
    }),
  );
};
