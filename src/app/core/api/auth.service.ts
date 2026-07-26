/**
 * Autenticazione.
 *
 * Nessuna gestione di stato qui: questo servizio parla HTTP e basta. Token, utente corrente
 * e coordinamento del refresh stanno in `AuthStore`, così l'interceptor non dipende da HTTP
 * e non si creano cicli.
 */
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { BaseApi } from './base-api.service';
import type { AuthResponse, LoginInput, RefreshInput, RegisterInput, UserPublic } from './models';
import { silentErrors } from '../utils/http-context';

@Injectable({ providedIn: 'root' })
export class AuthApi extends BaseApi {
  /** `POST /api/v1/auth/register` → 201 · 409 `EMAIL_ALREADY_USED` (gestito dal form). */
  register(input: RegisterInput): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(this.url('/auth/register'), input, {
      context: silentErrors(),
    });
  }

  /** `POST /api/v1/auth/login` → 200 · 401 `INVALID_CREDENTIALS` (gestito dal form). */
  login(input: LoginInput): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(this.url('/auth/login'), input, {
      context: silentErrors(),
    });
  }

  /**
   * `POST /api/v1/auth/refresh` — se il body è vuoto il backend usa il cookie HttpOnly.
   * Silenziosa: un refresh scaduto è un fatto normale, non un errore da notificare.
   */
  refresh(input: RefreshInput = {}): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(this.url('/auth/refresh'), input, {
      context: silentErrors(),
    });
  }

  /** `POST /api/v1/auth/logout` → 204 */
  logout(input: RefreshInput = {}): Observable<void> {
    return this.http.post<void>(this.url('/auth/logout'), input, { context: silentErrors() });
  }

  /** `POST /api/v1/auth/logout-all` 🔒 → 204 — revoca ogni sessione dell'utente. */
  logoutAll(): Observable<void> {
    return this.http.post<void>(this.url('/auth/logout-all'), {});
  }

  /** `GET /api/v1/auth/me` 🔒 */
  me(): Observable<UserPublic> {
    return this.http.get<UserPublic>(this.url('/auth/me'), { context: silentErrors() });
  }
}
