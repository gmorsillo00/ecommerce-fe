/**
 * Area amministrativa: statistiche, ordini, prodotti, magazzino, clienti.
 * Tutte le chiamate richiedono un utente con ruolo `admin` (403 `FORBIDDEN` altrimenti).
 *
 * Sugli intervalli: `from`/`to` sono date ISO (`2026-07-01`), inclusivo a sinistra ed
 * **esclusivo** a destra, interpretati in `Europe/Rome`. Vedi `lastDaysRange()` in
 * `core/utils/date.ts` per costruirli senza sbagliare il fuso.
 */
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { BaseApi } from './base-api.service';
import type {
  AdminCustomerDetail,
  AdminCustomerListItem,
  AdminCustomersStats,
  AdminOrderDetail,
  AdminOrderListItem,
  AdminOrdersQuery,
  AdminOverview,
  AdminProductInput,
  AdminProductListItem,
  AdminProductsQuery,
  AdminRefundInput,
  AdminTransitionInput,
  DateRangeQuery,
  Granularity,
  ItemsResponse,
  LowStockItem,
  OrderStatusBucket,
  Page,
  PaginationQuery,
  ProductDetail,
  RevenueSeriesResponse,
  TopProduct,
  TopProductsBy,
  Variant,
  VariantStockInput,
  Uuid,
} from './models';

@Injectable({ providedIn: 'root' })
export class AdminApi extends BaseApi {
  // ── Statistiche ──────────────────────────────────────────────────────────

  /** `GET /api/v1/admin/stats/overview` */
  statsOverview(query?: DateRangeQuery): Observable<AdminOverview> {
    return this.http.get<AdminOverview>(this.url('/admin/stats/overview'), {
      params: this.params(query as Record<string, string | undefined>),
    });
  }

  /** `GET /api/v1/admin/stats/revenue-series` — serie senza buchi, i bucket vuoti a 0. */
  statsRevenueSeries(
    query?: DateRangeQuery & { granularity?: Granularity },
  ): Observable<RevenueSeriesResponse> {
    return this.http.get<RevenueSeriesResponse>(this.url('/admin/stats/revenue-series'), {
      params: this.params(query as Record<string, string | undefined>),
    });
  }

  /** `GET /api/v1/admin/stats/top-products` */
  statsTopProducts(
    query?: DateRangeQuery & { limit?: number; by?: TopProductsBy },
  ): Observable<ItemsResponse<TopProduct>> {
    return this.http.get<ItemsResponse<TopProduct>>(this.url('/admin/stats/top-products'), {
      params: this.params(query as Record<string, string | number | undefined>),
    });
  }

  /** `GET /api/v1/admin/stats/order-status` — tutti gli stati, anche quelli a 0. */
  statsOrderStatus(query?: DateRangeQuery): Observable<ItemsResponse<OrderStatusBucket>> {
    return this.http.get<ItemsResponse<OrderStatusBucket>>(this.url('/admin/stats/order-status'), {
      params: this.params(query as Record<string, string | undefined>),
    });
  }

  /** `GET /api/v1/admin/stats/customers` */
  statsCustomers(query?: DateRangeQuery): Observable<AdminCustomersStats> {
    return this.http.get<AdminCustomersStats>(this.url('/admin/stats/customers'), {
      params: this.params(query as Record<string, string | undefined>),
    });
  }

  // ── Ordini ───────────────────────────────────────────────────────────────

  /** `GET /api/v1/admin/orders` */
  listOrders(query?: AdminOrdersQuery): Observable<Page<AdminOrderListItem>> {
    return this.http.get<Page<AdminOrderListItem>>(this.url('/admin/orders'), {
      params: this.params(query as Record<string, string | number | undefined>),
    });
  }

  /** `GET /api/v1/admin/orders/{number}` */
  getOrder(orderNumber: string): Observable<AdminOrderDetail> {
    return this.http.get<AdminOrderDetail>(
      this.url(`/admin/orders/${encodeURIComponent(orderNumber)}`),
    );
  }

  /**
   * `POST /api/v1/admin/orders/{number}/transition`
   * 409 `ILLEGAL_TRANSITION` · 422 `TRACKING_REQUIRED` (spedizione senza tracking).
   */
  transitionOrder(orderNumber: string, input: AdminTransitionInput): Observable<AdminOrderDetail> {
    return this.http.post<AdminOrderDetail>(
      this.url(`/admin/orders/${encodeURIComponent(orderNumber)}/transition`),
      input,
    );
  }

  /** `POST /api/v1/admin/orders/{number}/refund` — `amount_cents` omesso ⇒ rimborso totale. */
  refundOrder(orderNumber: string, input: AdminRefundInput): Observable<AdminOrderDetail> {
    return this.http.post<AdminOrderDetail>(
      this.url(`/admin/orders/${encodeURIComponent(orderNumber)}/refund`),
      input,
    );
  }

  /**
   * `GET /api/v1/admin/orders/export.csv` — `text/csv` con BOM UTF-8 e separatore `;`.
   * Risposta come `Blob`: il chiamante crea l'URL temporaneo per il download.
   */
  exportOrdersCsv(query?: AdminOrdersQuery): Observable<Blob> {
    return this.http.get(this.url('/admin/orders/export.csv'), {
      params: this.params(query as Record<string, string | number | undefined>),
      responseType: 'blob',
    });
  }

  // ── Catalogo ─────────────────────────────────────────────────────────────

  /** `GET /api/v1/admin/products` */
  listProducts(query?: AdminProductsQuery): Observable<Page<AdminProductListItem>> {
    return this.http.get<Page<AdminProductListItem>>(this.url('/admin/products'), {
      params: this.params(query as Record<string, string | number | boolean | undefined>),
    });
  }

  /** `POST /api/v1/admin/products` → 201 `ProductDetail` */
  createProduct(input: AdminProductInput): Observable<ProductDetail> {
    return this.http.post<ProductDetail>(this.url('/admin/products'), input);
  }

  /** `PATCH /api/v1/admin/products/{id}` */
  updateProduct(id: Uuid, input: AdminProductInput): Observable<ProductDetail> {
    return this.http.patch<ProductDetail>(
      this.url(`/admin/products/${encodeURIComponent(id)}`),
      input,
    );
  }

  /** `DELETE /api/v1/admin/products/{id}` → 204 — disattivazione logica, non cancellazione. */
  deactivateProduct(id: Uuid): Observable<void> {
    return this.http.delete<void>(this.url(`/admin/products/${encodeURIComponent(id)}`));
  }

  /** `PATCH /api/v1/admin/variants/{id}/stock` */
  updateVariantStock(id: Uuid, input: VariantStockInput): Observable<Variant> {
    return this.http.patch<Variant>(
      this.url(`/admin/variants/${encodeURIComponent(id)}/stock`),
      input,
    );
  }

  /** `GET /api/v1/admin/inventory/low-stock` */
  lowStock(): Observable<ItemsResponse<LowStockItem>> {
    return this.http.get<ItemsResponse<LowStockItem>>(this.url('/admin/inventory/low-stock'));
  }

  // ── Clienti ──────────────────────────────────────────────────────────────

  /** `GET /api/v1/admin/customers` */
  listCustomers(query?: PaginationQuery & { q?: string }): Observable<Page<AdminCustomerListItem>> {
    return this.http.get<Page<AdminCustomerListItem>>(this.url('/admin/customers'), {
      params: this.params(query as Record<string, string | number | undefined>),
    });
  }

  /** `GET /api/v1/admin/customers/{id}` */
  getCustomer(id: Uuid): Observable<AdminCustomerDetail> {
    return this.http.get<AdminCustomerDetail>(
      this.url(`/admin/customers/${encodeURIComponent(id)}`),
    );
  }
}
