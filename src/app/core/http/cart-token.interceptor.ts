/**
 * Header `X-Cart-Token` sulle chiamate a `/cart` e `/checkout`.
 *
 * Perché qui e non nei servizi: il token è un dettaglio di trasporto e va aggiunto **sempre**,
 * su ogni chiamata, senza che nessuno se lo debba ricordare. Ed è anche l'unico punto in cui
 * il token viene **salvato**: sia `POST /cart` sia `POST /cart/merge` restituiscono un token
 * (quello del merge è diverso da quello di partenza), e perderlo significa perdere il carrello.
 *
 * Sul server `PlatformStorageService` non persiste niente: nessun token di un utente può
 * finire nella memoria del processo SSR e riemergere nella pagina di un altro.
 */
import { HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';

import { PlatformStorageService, STORAGE_KEYS } from '../platform/platform-storage.service';

export const CART_TOKEN_HEADER = 'X-Cart-Token';

/** Path senza query string: un `?q=/cart` non deve ingannare i confronti. */
function pathOf(url: string): string {
  const queryIndex = url.indexOf('?');
  return queryIndex === -1 ? url : url.slice(0, queryIndex);
}

/** Solo le rotte che il contratto lega al carrello. */
function needsCartToken(url: string): boolean {
  const path = pathOf(url);
  return path.includes('/api/v1/cart') || path.includes('/api/v1/checkout');
}

/** `POST /api/v1/cart` **crea** il carrello: è l'unica chiamata che non porta il token. */
function isCartCreation(method: string, url: string): boolean {
  return method.toUpperCase() === 'POST' && pathOf(url).endsWith('/api/v1/cart');
}

function hasToken(body: unknown): body is { token: string } {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as { token?: unknown }).token === 'string'
  );
}

export const cartTokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!needsCartToken(req.url)) return next(req);

  const storage = inject(PlatformStorageService);
  const token = storage.get(STORAGE_KEYS.cartToken);

  const outgoing =
    token && !isCartCreation(req.method, req.url)
      ? req.clone({ setHeaders: { [CART_TOKEN_HEADER]: token } })
      : req;

  return next(outgoing).pipe(
    tap((event: HttpEvent<unknown>) => {
      if (!(event instanceof HttpResponse)) return;
      // Ogni risposta di tipo `Cart` porta il token corrente: dopo il merge è cambiato.
      if (hasToken(event.body)) storage.set(STORAGE_KEYS.cartToken, event.body.token);
    }),
  );
};
