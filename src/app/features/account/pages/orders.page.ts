/**
 * Storico ordini del cliente (`GET /api/v1/orders`, paginato).
 *
 * Il numero di pagina vive **nell'URL** (`?page=`), non in uno stato interno: il pulsante
 * «indietro» del browser torna alla pagina precedente dell'elenco e un link a
 * `/account/ordini?page=3` è condivisibile. Il flusso dati è dichiarativo — `switchMap` sul
 * numero di pagina — così due click ravvicinati non possono far arrivare le risposte in
 * ordine invertito: la richiesta precedente viene annullata.
 */
import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap, tap } from 'rxjs';

import { OrdersApi } from '../../../core/api/orders.service';
import type { OrderListItem, Page } from '../../../core/api/models';
import { formatDate, pluralize, toApiError, type ApiErrorInfo } from '../../../core/utils';
import { UiButton, UiEmptyState, UiPagination, UiPrice, UiSkeleton } from '../../../shared/ui';
import { OrderStatusBadge } from '../components/order-status-badge';

const PAGE_SIZE = 10;

/** Numero di pagina dall'URL: qualunque spazzatura diventa 1. */
function parsePage(raw: string | null): number {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 ? value : 1;
}

@Component({
  selector: 'app-orders',
  imports: [
    NgOptimizedImage,
    RouterLink,
    OrderStatusBadge,
    UiButton,
    UiEmptyState,
    UiPagination,
    UiPrice,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-xl tracking-tight sm:text-2xl">I miei ordini</h2>
        <p class="mt-1 text-sm text-muted">
          @if (total() > 0) {
            {{ total() }} {{ pluralizeOrders(total()) }} · pagina {{ currentPage() }} di
            {{ totalPages() }}
          } @else {
            Qui trovi lo stato e i dettagli di ogni acquisto.
          }
        </p>
      </div>
    </div>

    @if (loading() && !hasItems()) {
      <div class="mt-6 space-y-3">
        <ui-skeleton variant="rect" height="6.25rem" />
        <ui-skeleton variant="rect" height="6.25rem" />
        <ui-skeleton variant="rect" height="6.25rem" />
      </div>
    } @else if (error(); as info) {
      <div
        class="mt-6 rounded-xl border border-danger/20 bg-danger-subtle p-5 text-sm text-danger"
        role="alert"
      >
        <p class="font-medium">Non riusciamo a caricare i tuoi ordini.</p>
        <p class="mt-1">{{ info.message }}</p>
        <div class="mt-4">
          <ui-button variant="secondary" size="sm" (click)="retry()">Riprova</ui-button>
        </div>
      </div>
    } @else if (!hasItems()) {
      <div class="mt-6">
        <ui-empty-state
          title="Non hai ancora ordini"
          description="Quando completerai il primo acquisto lo troverai qui, con lo stato aggiornato e il tracking della spedizione."
        >
          <ui-button slot="action" [link]="['/catalogo']">Scopri il catalogo</ui-button>
        </ui-empty-state>
      </div>
    } @else {
      <ul class="mt-6 space-y-3" [class.opacity-60]="loading()">
        @for (order of orders(); track order.number) {
          <li>
            <a
              [routerLink]="['/account/ordini', order.number]"
              class="group flex items-center gap-4 rounded-xl border border-subtle bg-surface-raised p-3 shadow-xs transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-input hover:shadow-md focus-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-4"
            >
              @if (order.first_item_image_url) {
                <img
                  [ngSrc]="order.first_item_image_url"
                  width="72"
                  height="72"
                  [alt]="order.first_item_name"
                  class="size-16 shrink-0 rounded-lg object-cover sm:size-18"
                />
              } @else {
                <span
                  class="grid size-16 shrink-0 place-items-center rounded-lg bg-surface-sunken text-muted sm:size-18"
                  aria-hidden="true"
                >
                  <svg
                    class="size-6"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M4 7.5 12 3.5l8 4v9l-8 4-8-4v-9Z" />
                    <path d="M4 7.5 12 11.5l8-4M12 11.5V20" />
                  </svg>
                </span>
              }

              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span class="font-mono text-xs tracking-tight text-muted">
                    {{ order.number }}
                  </span>
                  <app-order-status-badge [status]="order.status" size="sm" />
                </div>

                <p class="mt-1 truncate text-sm font-medium text-strong group-hover:text-brand">
                  {{ order.first_item_name }}
                </p>
                <p class="mt-0.5 text-xs text-muted">
                  {{ formatPlaced(order.placed_at) }} ·
                  {{ order.item_count }} {{ pluralizeItems(order.item_count) }}
                </p>
              </div>

              <div class="flex shrink-0 items-center gap-2 sm:gap-4">
                <ui-price [cents]="order.total_cents" [currency]="order.currency" />
                <svg
                  class="size-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 3 5 5-5 5" />
                </svg>
              </div>
            </a>
          </li>
        }
      </ul>

      @if (totalPages() > 1) {
        <div class="mt-6">
          <ui-pagination
            [page]="currentPage()"
            [total]="total()"
            [pageSize]="pageSize"
            (pageChange)="goToPage($event)"
          />
        </div>
      }
    }
  `,
})
export class OrdersPage {
  private readonly api = inject(OrdersApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly pluralizeOrders = (count: number) => pluralize(count, 'ordine', 'ordini');
  protected readonly pluralizeItems = (count: number) => pluralize(count, 'articolo', 'articoli');
  protected readonly formatPlaced = (value: string) => formatDate(value);

  // Parte da `true`: la prima emissione di `toObservable` arriva dopo il primo rendering e
  // senza questo, per un frame, si vedrebbe lo stato «non hai ancora ordini».
  protected readonly loading = signal(true);
  protected readonly error = signal<ApiErrorInfo | null>(null);

  /** Incrementato dal bottone «Riprova»: rilancia la stessa pagina. */
  private readonly retryTick = signal(0);

  private readonly urlPage = toSignal(
    this.route.queryParamMap.pipe(map((params) => parsePage(params.get('page')))),
    { initialValue: 1 },
  );

  private readonly request = computed(() => ({ page: this.urlPage(), tick: this.retryTick() }));

  private readonly result = toSignal(
    toObservable(this.request).pipe(
      tap(() => {
        this.loading.set(true);
        this.error.set(null);
      }),
      // `switchMap`: la richiesta precedente viene annullata, niente risposte fuori ordine.
      switchMap(({ page }) =>
        this.api.list({ page, size: PAGE_SIZE }).pipe(
          catchError((error: unknown) => {
            this.error.set(toApiError(error));
            return of(null);
          }),
        ),
      ),
      tap(() => this.loading.set(false)),
    ),
    { initialValue: null as Page<OrderListItem> | null },
  );

  protected readonly orders = computed<readonly OrderListItem[]>(() => this.result()?.items ?? []);
  protected readonly total = computed(() => this.result()?.total ?? 0);
  protected readonly totalPages = computed(() => this.result()?.pages ?? 1);
  protected readonly currentPage = computed(() => this.result()?.page ?? this.urlPage());
  protected readonly hasItems = computed(() => this.orders().length > 0);

  protected goToPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }

  protected retry(): void {
    this.retryTick.update((tick) => tick + 1);
  }
}
