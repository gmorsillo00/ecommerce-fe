/** Ordini del cliente autenticato. */
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { BaseApi } from './base-api.service';
import type { OrderDetail, OrderListItem, Page, PaginationQuery } from './models';

@Injectable({ providedIn: 'root' })
export class OrdersApi extends BaseApi {
  /** `GET /api/v1/orders` 🔒 */
  list(query?: PaginationQuery): Observable<Page<OrderListItem>> {
    return this.http.get<Page<OrderListItem>>(this.url('/orders'), {
      params: this.params(query as Record<string, number | undefined>),
    });
  }

  /** `GET /api/v1/orders/{number}` 🔒 — 404 se l'ordine non è dell'utente. */
  get(orderNumber: string): Observable<OrderDetail> {
    return this.http.get<OrderDetail>(this.url(`/orders/${encodeURIComponent(orderNumber)}`));
  }

  /** `POST /api/v1/orders/{number}/cancel` 🔒 — 409 `ILLEGAL_TRANSITION` se già spedito. */
  cancel(orderNumber: string): Observable<OrderDetail> {
    return this.http.post<OrderDetail>(
      this.url(`/orders/${encodeURIComponent(orderNumber)}/cancel`),
      {},
    );
  }
}
