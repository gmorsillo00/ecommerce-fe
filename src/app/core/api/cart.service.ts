/**
 * Carrello.
 *
 * L'header `X-Cart-Token` **non** viene aggiunto qui: lo mette il `cartTokenInterceptor`,
 * che è anche l'unico posto dove il token viene riletto e salvato. Un solo punto di verità
 * significa nessuna richiesta che parte senza token per una dimenticanza.
 */
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { BaseApi } from './base-api.service';
import type { AddCartItemInput, Cart, CouponInput, UpdateCartItemInput, Uuid } from './models';
import { silentErrors } from '../utils/http-context';

@Injectable({ providedIn: 'root' })
export class CartApi extends BaseApi {
  /** `POST /api/v1/cart` → 201 `Cart` (contiene il `token` da memorizzare). */
  create(): Observable<Cart> {
    return this.http.post<Cart>(this.url('/cart'), {});
  }

  /**
   * `GET /api/v1/cart` → 404 se il token è sconosciuto o scaduto.
   * Silenziosa: il 404 è un caso normale all'avvio e lo gestisce `CartStore`.
   */
  get(): Observable<Cart> {
    return this.http.get<Cart>(this.url('/cart'), { context: silentErrors() });
  }

  /** `POST /api/v1/cart/items` — se la variante c'è già, il backend **somma** le quantità. */
  addItem(input: AddCartItemInput): Observable<Cart> {
    return this.http.post<Cart>(this.url('/cart/items'), input);
  }

  /** `PATCH /api/v1/cart/items/{item_id}` — `qty: 0` rimuove la riga. */
  updateItem(itemId: Uuid, input: UpdateCartItemInput): Observable<Cart> {
    return this.http.patch<Cart>(this.url(`/cart/items/${encodeURIComponent(itemId)}`), input);
  }

  /** `DELETE /api/v1/cart/items/{item_id}` */
  removeItem(itemId: Uuid): Observable<Cart> {
    return this.http.delete<Cart>(this.url(`/cart/items/${encodeURIComponent(itemId)}`));
  }

  /** `POST /api/v1/cart/coupon` → 409 `COUPON_INVALID`. */
  applyCoupon(input: CouponInput): Observable<Cart> {
    return this.http.post<Cart>(this.url('/cart/coupon'), input);
  }

  /** `DELETE /api/v1/cart/coupon` */
  removeCoupon(): Observable<Cart> {
    return this.http.delete<Cart>(this.url('/cart/coupon'));
  }

  /**
   * `POST /api/v1/cart/merge` 🔒 — fonde il carrello anonimo in quello dell'utente.
   * La risposta porta un **token nuovo**: lo salva l'interceptor.
   */
  merge(): Observable<Cart> {
    return this.http.post<Cart>(this.url('/cart/merge'), {}, { context: silentErrors() });
  }
}
