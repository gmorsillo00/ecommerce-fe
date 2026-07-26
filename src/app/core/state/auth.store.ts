/**
 * Sessione dell'utente.
 *
 * Contiene anche il **coordinamento del refresh**, ed è il motivo per cui vive qui e non
 * nell'interceptor: quando dieci richieste vanno in 401 insieme deve partire **un solo**
 * `POST /auth/refresh`. `refreshOnce()` restituisce sempre lo stesso flusso condiviso
 * finché il refresh è in volo; le richieste in attesa si accodano su quello.
 *
 * Persistenza: token e utente in `localStorage` tramite `PlatformStorageService`, così un
 * reload non butta fuori l'utente. Il backend mette gli stessi token anche in cookie
 * HttpOnly (più sicuri) e `refresh` funziona anche senza corpo: se `localStorage` è vuoto
 * ma il cookie c'è, la sessione si recupera comunque.
 */
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, catchError, defer, finalize, of, shareReplay, tap, throwError } from 'rxjs';

import { AuthApi } from '../api/auth.service';
import type { AuthResponse, LoginInput, RegisterInput, UserPublic } from '../api/models';
import { PlatformStorageService, STORAGE_KEYS } from '../platform/platform-storage.service';
import { CartStore } from './cart.store';
import { ToastStore } from './toast.store';
import { type ApiErrorInfo, toApiError } from '../utils/api-error';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly api = inject(AuthApi);
  private readonly storage = inject(PlatformStorageService);
  private readonly cart = inject(CartStore);
  private readonly toasts = inject(ToastStore);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _user = signal<UserPublic | null>(null);
  private readonly _accessToken = signal<string | null>(null);
  private readonly _refreshToken = signal<string | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<ApiErrorInfo | null>(null);

  /** Refresh in volo, condiviso da tutte le richieste in attesa. */
  private refreshing: Observable<AuthResponse> | null = null;

  // ── Lettura ──────────────────────────────────────────────────────────────

  readonly user = this._user.asReadonly();
  readonly accessToken = this._accessToken.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  readonly isAuthenticated = computed(() => this._user() !== null);
  readonly isAdmin = computed(() => this._user()?.role === 'admin');
  readonly displayName = computed(() => this._user()?.full_name ?? '');

  /** Iniziali per l'avatar testuale del menu utente. */
  readonly initials = computed(() => {
    const name = this._user()?.full_name.trim();
    if (!name) return '';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  });

  constructor() {
    this.restore();
  }

  // ── Comandi ──────────────────────────────────────────────────────────────

  login(input: LoginInput): Observable<AuthResponse> {
    return this.authenticate(this.api.login(input), 'Bentornato');
  }

  register(input: RegisterInput): Observable<AuthResponse> {
    return this.authenticate(this.api.register(input), 'Account creato');
  }

  /** Ricarica l'utente corrente dal token in essere (utile dopo un reload). */
  loadMe(): Observable<UserPublic | null> {
    if (!this._accessToken() && !this._refreshToken()) return of(null);
    return this.api.me().pipe(
      tap((user) => {
        this._user.set(user);
        this.storage.setJson(STORAGE_KEYS.user, user);
      }),
      catchError((error: unknown) => {
        // Un 401 qui significa che né access né refresh sono più validi: fuori.
        if (toApiError(error).status === 401) this.clearSession();
        return of(null);
      }),
    );
  }

  /**
   * Un solo refresh per volta: le richieste che arrivano mentre è in corso ricevono lo
   * stesso Observable e quindi la stessa risposta.
   */
  refreshOnce(): Observable<AuthResponse> {
    if (this.refreshing) return this.refreshing;

    const stored = this._refreshToken();
    this.refreshing = this.api.refresh(stored ? { refresh_token: stored } : {}).pipe(
      tap((response) => this.applySession(response)),
      finalize(() => {
        this.refreshing = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    return this.refreshing;
  }

  /** `true` se ha senso tentare un refresh: senza indizi di sessione non si tenta nemmeno. */
  canRefresh(): boolean {
    return this.isBrowser && (this._refreshToken() !== null || this._user() !== null);
  }

  logout(): Observable<void> {
    const stored = this._refreshToken();
    const request = this.api.logout(stored ? { refresh_token: stored } : {}).pipe(
      catchError(() => of(void 0)),
      finalize(() => {
        this.clearSession();
        // Il carrello dell'utente non resta in mano a chi usa il dispositivo dopo di lui.
        this.cart.clear();
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    request.subscribe();
    return request;
  }

  /** Svuota la sessione in memoria e su disco. Non chiama il backend. */
  clearSession(): void {
    this._user.set(null);
    this._accessToken.set(null);
    this._refreshToken.set(null);
    this.refreshing = null;
    this.storage.remove(STORAGE_KEYS.accessToken);
    this.storage.remove(STORAGE_KEYS.refreshToken);
    this.storage.remove(STORAGE_KEYS.user);
  }

  // ── Interno ──────────────────────────────────────────────────────────────

  private authenticate(
    source: Observable<AuthResponse>,
    successTitle: string,
  ): Observable<AuthResponse> {
    // `defer`: lo stato di caricamento parte alla sottoscrizione, non alla chiamata del
    // metodo, altrimenti un form che non si iscrive lascia lo spinner acceso per sempre.
    return defer(() => {
      this._loading.set(true);
      this._error.set(null);
      return source;
    }).pipe(
      tap((response) => {
        this.applySession(response);
        // Fusione del carrello anonimo in quello dell'utente: righe sommate, non duplicate.
        this.cart.merge();
        this.toasts.success(successTitle, response.user.full_name);
      }),
      catchError((error: unknown) => {
        this._error.set(toApiError(error));
        return throwError(() => error);
      }),
      finalize(() => this._loading.set(false)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
  }

  private applySession(response: AuthResponse): void {
    this._accessToken.set(response.access_token);
    this._refreshToken.set(response.refresh_token ?? null);
    this._user.set(response.user);

    this.storage.set(STORAGE_KEYS.accessToken, response.access_token);
    if (response.refresh_token) this.storage.set(STORAGE_KEYS.refreshToken, response.refresh_token);
    this.storage.setJson(STORAGE_KEYS.user, response.user);
  }

  private restore(): void {
    if (!this.isBrowser) return;
    this._accessToken.set(this.storage.get(STORAGE_KEYS.accessToken));
    this._refreshToken.set(this.storage.get(STORAGE_KEYS.refreshToken));
    this._user.set(this.storage.getJson<UserPublic>(STORAGE_KEYS.user));
  }
}
