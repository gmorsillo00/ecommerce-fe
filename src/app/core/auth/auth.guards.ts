/**
 * Guard funzionali, **SSR-safe**.
 *
 * Sul server non c'è token in memoria: le rotte protette sono marcate
 * `RenderMode.Client` in `app.routes.server.ts`, quindi la guard vi gira solo nel browser.
 * Se venisse eseguita sul server, `AuthStore.isAuthenticated()` è `false` e si finisce
 * sul login: nessun accesso a `localStorage`, nessun errore di rendering.
 */
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthStore } from '../state/auth.store';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);

  if (auth.isAuthenticated()) return true;
  return router.createUrlTree(['/accedi'], { queryParams: { redirect: state.url } });
};

export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);

  if (auth.isAdmin()) return true;
  if (auth.isAuthenticated()) return router.createUrlTree(['/']);
  return router.createUrlTree(['/accedi'], { queryParams: { redirect: state.url } });
};

/** Impedisce a un utente già autenticato di rivedere login/registrazione. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  return auth.isAuthenticated() ? router.createUrlTree(['/account']) : true;
};
