/**
 * Stato del carrello.
 *
 * Scelte che vale la pena spiegare:
 *
 * 1. **Il carrello nasce al primo utilizzo, non all'avvio.** Creare un carrello per ogni
 *    visitatore che apre la home significa riempire il database di righe vuote (e i grafici
 *    di conversione di rumore). `ensureCart()` crea solo quando serve davvero.
 * 2. **Le mutazioni partono subito e restituiscono l'Observable.** Con `shareReplay` la
 *    richiesta è una sola: chi non ha bisogno del risultato chiama `cart.add(id)` e basta,
 *    chi deve reagire fa `.subscribe()` sullo stesso flusso senza duplicare la chiamata.
 *    È il compromesso che evita il classico bug “ho chiamato lo store e non è successo nulla”.
 * 3. **Gli errori del carrello li segnala lo store**, non le pagine: `OUT_OF_STOCK` e
 *    `COUPON_INVALID` passano indenni dall'`errorInterceptor` proprio perché il messaggio
 *    va dato qui, una volta sola, con il testo giusto.
 */
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, catchError, defer, finalize, of, shareReplay, switchMap, tap, throwError } from 'rxjs';

import { CartApi } from '../api/cart.service';
import type { Cart, CartItem, CartTotals, Uuid } from '../api/models';
import { PlatformStorageService, STORAGE_KEYS } from '../platform/platform-storage.service';
import { ToastStore } from './toast.store';
import { type ApiErrorInfo, toApiError } from '../utils/api-error';

const EMPTY_TOTALS: CartTotals = {
  subtotal_cents: 0,
  discount_cents: 0,
  shipping_cents: 0,
  tax_cents: 0,
  total_cents: 0,
  currency: 'EUR',
  free_shipping_missing_cents: 0,
};

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly api = inject(CartApi);
  private readonly storage = inject(PlatformStorageService);
  private readonly toasts = inject(ToastStore);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _cart = signal<Cart | null>(null);
  private readonly _token = signal<string | null>(null);
  private readonly _inflight = signal(0);
  private readonly _error = signal<ApiErrorInfo | null>(null);
  private readonly _drawerOpen = signal(false);
  private readonly _pendingItemIds = signal<readonly Uuid[]>([]);

  /** Deduplica `ensureCart()`: due click ravvicinati non devono creare due carrelli. */
  private ensuring: Observable<Cart> | null = null;

  // ── Lettura ──────────────────────────────────────────────────────────────

  readonly cart = this._cart.asReadonly();
  readonly token = this._token.asReadonly();
  readonly error = this._error.asReadonly();
  readonly drawerOpen = this._drawerOpen.asReadonly();
  readonly pendingItemIds = this._pendingItemIds.asReadonly();

  /** `true` finché c'è almeno una richiesta di carrello in volo. */
  readonly loading = computed(() => this._inflight() > 0);

  readonly items = computed<readonly CartItem[]>(() => this._cart()?.items ?? []);
  readonly coupon = computed(() => this._cart()?.coupon ?? null);
  readonly totals = computed<CartTotals>(() => this._cart()?.totals ?? EMPTY_TOTALS);
  readonly currency = computed(() => this._cart()?.currency ?? 'EUR');

  /** Somma delle quantità: è il numero da mostrare nel badge dell'header. */
  readonly itemCount = computed(() => this._cart()?.item_count ?? 0);
  readonly lineCount = computed(() => this.items().length);
  readonly isEmpty = computed(() => this.itemCount() === 0);

  readonly subtotalCents = computed(() => this.totals().subtotal_cents);
  readonly discountCents = computed(() => this.totals().discount_cents);
  readonly shippingCents = computed(() => this.totals().shipping_cents);
  readonly taxCents = computed(() => this.totals().tax_cents);
  readonly totalCents = computed(() => this.totals().total_cents);
  readonly freeShippingMissingCents = computed(() => this.totals().free_shipping_missing_cents);
  readonly hasFreeShipping = computed(
    () => !this.isEmpty() && this.totals().free_shipping_missing_cents === 0,
  );

  /** Righe la cui quantità supera la disponibilità attuale: il checkout va bloccato. */
  readonly unavailableItems = computed(() => this.items().filter((item) => item.available_qty < item.qty));
  readonly hasStockIssues = computed(() => this.unavailableItems().length > 0);

  constructor() {
    // Il token vive in `localStorage`: sopravvive al reload, non esiste sul server.
    this._token.set(this.storage.get(STORAGE_KEYS.cartToken));
  }

  // ── Ciclo di vita ────────────────────────────────────────────────────────

  /**
   * Ricarica il carrello **solo se** un token è già presente: da chiamare all'avvio
   * (nel browser) per riempire il badge dell'header senza creare nulla.
   */
  hydrate(): void {
    if (!this.isBrowser || this._cart() !== null || !this._token()) return;
    this.api
      .get()
      .pipe(
        catchError((error: unknown) => {
          // Token scaduto o sconosciuto: si dimentica e si riparte da zero al primo uso.
          if (toApiError(error).status === 404) this.setToken(null);
          return of(null);
        }),
      )
      .subscribe((cart) => {
        if (cart) this.accept(cart);
      });
  }

  /** Carrello esistente o appena creato. Unico punto in cui nasce un carrello. */
  ensureCart(): Observable<Cart> {
    const current = this._cart();
    if (current) return of(current);
    if (this.ensuring) return this.ensuring;

    this.ensuring = this.run(
      defer(() => {
        if (!this._token()) return this.api.create();
        return this.api.get().pipe(
          catchError((error: unknown) => {
            if (toApiError(error).status === 404) {
              this.setToken(null);
              return this.api.create();
            }
            return throwError(() => error);
          }),
        );
      }),
      {
        onSettled: () => {
          this.ensuring = null;
        },
      },
    );

    return this.ensuring;
  }

  /** Rilettura dal server (dopo un login, o quando la disponibilità può essere cambiata). */
  refresh(): Observable<Cart> {
    if (!this._token()) return this.ensureCart();
    return this.run(this.api.get());
  }

  // ── Mutazioni ────────────────────────────────────────────────────────────

  /** Aggiunge una variante. Se è già nel carrello il backend **somma** le quantità. */
  add(variantId: Uuid, qty = 1, options?: { openDrawer?: boolean }): Observable<Cart> {
    const openDrawer = options?.openDrawer ?? true;
    return this.run(
      this.ensureCart().pipe(switchMap(() => this.api.addItem({ variant_id: variantId, qty }))),
      {
        onSuccess: () => {
          if (openDrawer) this.openDrawer();
          this.toasts.success(
            'Aggiunto al carrello',
            qty > 1 ? `${qty} articoli aggiunti.` : undefined,
          );
        },
      },
    );
  }

  /** Cambia la quantità di una riga. `qty <= 0` la rimuove. */
  update(itemId: Uuid, qty: number): Observable<Cart> {
    if (qty <= 0) return this.remove(itemId);
    this.markPending(itemId, true);
    return this.run(this.api.updateItem(itemId, { qty }), {
      onSettled: () => this.markPending(itemId, false),
    });
  }

  remove(itemId: Uuid): Observable<Cart> {
    this.markPending(itemId, true);
    return this.run(this.api.removeItem(itemId), {
      onSettled: () => this.markPending(itemId, false),
      onSuccess: () => this.toasts.info('Articolo rimosso dal carrello'),
    });
  }

  applyCoupon(code: string): Observable<Cart> {
    const normalized = code.trim().toUpperCase();
    return this.run(this.ensureCart().pipe(switchMap(() => this.api.applyCoupon({ code: normalized }))), {
      onSuccess: (cart) =>
        this.toasts.success('Codice sconto applicato', cart.coupon?.label ?? normalized),
    });
  }

  removeCoupon(): Observable<Cart> {
    return this.run(this.api.removeCoupon(), {
      onSuccess: () => this.toasts.info('Codice sconto rimosso'),
    });
  }

  /**
   * Fonde il carrello anonimo in quello dell'utente appena autenticato.
   * Non solleva: se non c'è nulla da fondere il login non deve fallire per questo.
   * Il token della risposta è **nuovo** e viene salvato.
   */
  merge(): Observable<Cart | null> {
    const shared = this.api.merge().pipe(
      tap((cart) => this.accept(cart)),
      catchError(() => of(null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    shared.subscribe();
    return shared;
  }

  /**
   * Dimentica il carrello locale (dopo il checkout, o al logout). Non esiste un endpoint
   * per svuotare un carrello: l'ordine lo marca `converted` lato backend.
   */
  clear(): void {
    this._cart.set(null);
    this._error.set(null);
    this._pendingItemIds.set([]);
    this.ensuring = null;
    this.setToken(null);
    this.closeDrawer();
  }

  // ── Drawer ───────────────────────────────────────────────────────────────

  openDrawer(): void {
    this._drawerOpen.set(true);
  }

  closeDrawer(): void {
    this._drawerOpen.set(false);
  }

  toggleDrawer(): void {
    this._drawerOpen.update((open) => !open);
  }

  // ── Interno ──────────────────────────────────────────────────────────────

  /**
   * Esegue un'operazione sul carrello: conta il caricamento, applica la risposta,
   * normalizza e segnala l'errore. Parte immediatamente e resta condivisa.
   */
  private run(
    source: Observable<Cart>,
    hooks?: { onSuccess?: (cart: Cart) => void; onSettled?: () => void },
  ): Observable<Cart> {
    const shared = defer(() => {
      this._inflight.update((n) => n + 1);
      this._error.set(null);
      return source;
    }).pipe(
      tap((cart) => {
        this.accept(cart);
        hooks?.onSuccess?.(cart);
      }),
      catchError((error: unknown) => {
        const info = toApiError(error);
        this._error.set(info);
        this.toasts.error(this.errorTitle(info), info.message);
        return throwError(() => error);
      }),
      finalize(() => {
        this._inflight.update((n) => Math.max(0, n - 1));
        hooks?.onSettled?.();
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    // Avvio immediato: il chiamante può ignorare il ritorno senza perdere l'operazione.
    // L'errore è già stato notificato sopra, qui si evita solo l'“unhandled error”.
    shared.subscribe({ error: () => undefined });
    return shared;
  }

  private errorTitle(info: ApiErrorInfo): string {
    switch (info.code) {
      case 'OUT_OF_STOCK':
        return 'Disponibilità insufficiente';
      case 'COUPON_INVALID':
        return 'Codice sconto non valido';
      case 'CART_EMPTY':
        return 'Il carrello è vuoto';
      default:
        return 'Operazione non riuscita';
    }
  }

  private accept(cart: Cart): void {
    this._cart.set(cart);
    this.setToken(cart.token);
  }

  private setToken(token: string | null): void {
    this._token.set(token);
    if (token) this.storage.set(STORAGE_KEYS.cartToken, token);
    else this.storage.remove(STORAGE_KEYS.cartToken);
  }

  private markPending(itemId: Uuid, pending: boolean): void {
    this._pendingItemIds.update((ids) =>
      pending ? (ids.includes(itemId) ? ids : [...ids, itemId]) : ids.filter((id) => id !== itemId),
    );
  }
}
