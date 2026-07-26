/**
 * Checkout e pagamenti.
 *
 * `Idempotency-Key` è **obbligatorio** su creazione ordine e conferma pagamento. La chiave
 * la passa il chiamante: deve restare la stessa per tutti i retry dello stesso tentativo
 * (una chiave nuova a ogni click significa due ordini). Se non viene passata se ne genera
 * una, ma la pagina di checkout deve gestirla esplicitamente.
 */
import { Injectable } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

import { BaseApi } from './base-api.service';
import type {
  CheckoutInput,
  CheckoutQuoteInput,
  CheckoutQuoteResponse,
  CheckoutResponse,
  ConfirmPaymentInput,
  ConfirmPaymentResponse,
  Uuid,
} from './models';
import { IDEMPOTENCY_HEADER, newIdempotencyKey } from '../utils/idempotency';

@Injectable({ providedIn: 'root' })
export class CheckoutApi extends BaseApi {
  /** `POST /api/v1/checkout/quote` — totali e opzioni di spedizione, senza creare nulla. */
  quote(input: CheckoutQuoteInput): Observable<CheckoutQuoteResponse> {
    return this.http.post<CheckoutQuoteResponse>(this.url('/checkout/quote'), input);
  }

  /**
   * `POST /api/v1/checkout` → 201 `{ order, payment }`.
   * 409 `CART_EMPTY` / `OUT_OF_STOCK`, 422 `VALIDATION_ERROR`.
   */
  createOrder(input: CheckoutInput, idempotencyKey: string = newIdempotencyKey()): Observable<CheckoutResponse> {
    return this.http.post<CheckoutResponse>(this.url('/checkout'), input, {
      headers: new HttpHeaders({ [IDEMPOTENCY_HEADER]: idempotencyKey }),
    });
  }

  /**
   * `POST /api/v1/payments/{payment_id}/confirm` → 200, oppure 402 `PAYMENT_FAILED`.
   *
   * Attenzione: `status: 'succeeded'` **non** significa che l'ordine sia già `paid` —
   * la verità sul pagamento è il webhook. Dopo la conferma si fa polling su
   * `OrdersApi.get(number)` (max 10 tentativi ogni 500 ms).
   */
  confirmPayment(
    paymentId: Uuid,
    input: ConfirmPaymentInput,
    idempotencyKey: string = newIdempotencyKey(),
  ): Observable<ConfirmPaymentResponse> {
    return this.http.post<ConfirmPaymentResponse>(
      this.url(`/payments/${encodeURIComponent(paymentId)}/confirm`),
      input,
      { headers: new HttpHeaders({ [IDEMPOTENCY_HEADER]: idempotencyKey }) },
    );
  }
}
