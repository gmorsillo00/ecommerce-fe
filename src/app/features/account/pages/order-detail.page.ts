/**
 * Dettaglio di un ordine (`GET /api/v1/orders/{number}`).
 *
 * Il pezzo centrale è la **timeline degli `order_events`**: è l'audit append-only del
 * backend, quindi racconta la storia vera dell'ordine («Ordine ricevuto → Pagamento
 * confermato → In preparazione → Spedito») senza che il client debba dedurre nulla.
 *
 * Altre due cose che contano:
 * - gli articoli mostrano i **dati congelati** al momento del checkout (`product_name`,
 *   `variant_sku`, `unit_price_cents`, aliquota): se il prodotto cambia prezzo domani,
 *   questa pagina continua a dire quello che il cliente ha pagato;
 * - «Annulla ordine» compare **solo** se `can_cancel` è `true`. Se nel frattempo l'ordine è
 *   avanzato, il backend risponde 409 `ILLEGAL_TRANSITION`: si spiega in italiano cosa è
 *   successo e si ricarica l'ordine, così l'interfaccia torna a dire la verità.
 */
import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap, tap } from 'rxjs';

import { OrdersApi } from '../../../core/api/orders.service';
import type { OrderDetail } from '../../../core/api/models';
import { ToastStore } from '../../../core/state/toast.store';
import {
  formatDateTime,
  formatMoney,
  formatTaxRate,
  orderStatusLabel,
  paymentStatusLabel,
  pluralize,
  shippingMethodLabel,
  toApiError,
  type ApiErrorInfo,
} from '../../../core/utils';
import { UiButton, UiCard, UiPrice, UiSkeleton } from '../../../shared/ui';
import { AccountStore } from '../components/account.store';
import { ConfirmDialog } from '../components/confirm-dialog';
import { OrderStatusBadge } from '../components/order-status-badge';
import { OrderTimeline } from '../components/order-timeline';

@Component({
  selector: 'app-order-detail',
  imports: [
    NgOptimizedImage,
    RouterLink,
    ConfirmDialog,
    OrderStatusBadge,
    OrderTimeline,
    UiButton,
    UiCard,
    UiPrice,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <a
      routerLink="/account/ordini"
      class="inline-flex items-center gap-1.5 rounded-md text-sm text-muted transition-colors duration-150 hover:text-strong focus-ring motion-reduce:transition-none"
    >
      <svg
        class="size-4"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M10 3 5 8l5 5" />
      </svg>
      Tutti gli ordini
    </a>

    @if (loading() && !order()) {
      <div class="mt-4 space-y-4">
        <ui-skeleton variant="rect" height="5rem" />
        <ui-skeleton variant="rect" height="18rem" />
      </div>
    } @else if (notFound()) {
      <div class="mt-4 rounded-xl border border-subtle bg-surface-raised p-6 text-center">
        <h2 class="text-lg">Ordine non trovato</h2>
        <p class="mx-auto mt-2 max-w-prose text-sm text-muted">
          Il numero <span class="font-mono">{{ number() }}</span> non corrisponde a nessun ordine
          del tuo account. Se hai ordinato come ospite, il riepilogo è nella email di conferma.
        </p>
        <div class="mt-5 flex justify-center">
          <ui-button variant="secondary" [link]="['/account/ordini']">
            Torna ai miei ordini
          </ui-button>
        </div>
      </div>
    } @else if (error(); as info) {
      <div
        class="mt-4 rounded-xl border border-danger/20 bg-danger-subtle p-5 text-sm text-danger"
        role="alert"
      >
        <p class="font-medium">Non riusciamo a caricare l'ordine.</p>
        <p class="mt-1">{{ info.message }}</p>
        <div class="mt-4">
          <ui-button variant="secondary" size="sm" (click)="retry()">Riprova</ui-button>
        </div>
      </div>
    } @else if (order(); as detail) {
      <!-- Intestazione -->
      <header class="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="font-mono text-xl tracking-tight sm:text-2xl">{{ detail.number }}</h2>
            <app-order-status-badge [status]="detail.status" />
          </div>
          <p class="mt-1.5 text-sm text-muted">
            Ordine del {{ dateTime(detail.placed_at) }} ·
            {{ itemsCount(detail) }}
          </p>
        </div>

        @if (detail.can_cancel) {
          <ui-button variant="secondary" (click)="openCancel()">Annulla ordine</ui-button>
        }
      </header>

      @if (cancelNotice(); as notice) {
        <div
          class="mt-4 rounded-xl border border-warning/25 bg-warning-subtle px-4 py-3 text-sm text-warning"
          role="status"
        >
          {{ notice }}
        </div>
      }

      <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        <!-- Colonna principale -->
        <div class="space-y-6">
          <ui-card title="Avanzamento" subtitle="Storico degli stati dell'ordine">
            <app-order-timeline [events]="detail.events" />
          </ui-card>

          <ui-card
            title="Articoli"
            subtitle="Nomi e prezzi come al momento dell’acquisto"
            padding="none"
          >
            <ul class="divide-y divide-subtle">
              @for (item of detail.items; track item.id) {
                <li class="flex gap-4 p-4 sm:px-5">
                  @if (item.image_url) {
                    <img
                      [ngSrc]="item.image_url"
                      width="72"
                      height="72"
                      [alt]="item.product_name"
                      class="size-16 shrink-0 rounded-lg object-cover sm:size-18"
                    />
                  } @else {
                    <span
                      class="size-16 shrink-0 rounded-lg bg-surface-sunken sm:size-18"
                      aria-hidden="true"
                    ></span>
                  }

                  <div class="min-w-0 flex-1">
                    @if (item.product_slug) {
                      <a
                        [routerLink]="['/prodotto', item.product_slug]"
                        class="block text-sm font-medium text-strong hover:text-brand focus-ring"
                      >
                        {{ item.product_name }}
                      </a>
                    } @else {
                      <p class="text-sm font-medium text-strong">{{ item.product_name }}</p>
                    }

                    <p class="mt-0.5 text-xs text-muted">{{ item.variant_name }}</p>
                    <p class="mt-0.5 font-mono text-xs text-muted">{{ item.sku }}</p>
                    <p class="mt-1.5 text-xs text-muted">
                      {{ item.qty }} × {{ money(item.unit_price_cents, detail.currency) }} · IVA
                      {{ taxRate(item.tax_rate_bp) }}
                    </p>
                  </div>

                  <div class="shrink-0 text-right">
                    <ui-price [cents]="item.line_total_cents" [currency]="detail.currency" />
                  </div>
                </li>
              }
            </ul>
          </ui-card>

          @if (detail.customer_note) {
            <ui-card title="Nota per il corriere">
              <p class="text-sm text-default">{{ detail.customer_note }}</p>
            </ui-card>
          }
        </div>

        <!-- Colonna laterale -->
        <div class="space-y-6">
          <ui-card title="Riepilogo">
            <dl class="space-y-2 text-sm">
              <div class="flex items-baseline justify-between gap-3">
                <dt class="text-muted">Subtotale</dt>
                <dd class="tabular text-strong">
                  {{ money(detail.subtotal_cents, detail.currency) }}
                </dd>
              </div>

              @if (detail.discount_cents > 0) {
                <div class="flex items-baseline justify-between gap-3">
                  <dt class="text-muted">
                    Sconto
                    @if (detail.coupon_code) {
                      <span class="font-mono text-xs">({{ detail.coupon_code }})</span>
                    }
                  </dt>
                  <dd class="tabular text-success">
                    −{{ money(detail.discount_cents, detail.currency) }}
                  </dd>
                </div>
              }

              <div class="flex items-baseline justify-between gap-3">
                <dt class="text-muted">Spedizione</dt>
                <dd class="tabular text-strong">
                  @if (detail.shipping_cents === 0) {
                    Gratuita
                  } @else {
                    {{ money(detail.shipping_cents, detail.currency) }}
                  }
                </dd>
              </div>

              <div
                class="flex items-baseline justify-between gap-3 border-t border-subtle pt-2 text-base"
              >
                <dt class="font-semibold text-strong">Totale</dt>
                <dd>
                  <ui-price [cents]="detail.total_cents" [currency]="detail.currency" />
                </dd>
              </div>

              @if (detail.refunded_total_cents > 0) {
                <div
                  class="mt-2 flex items-baseline justify-between gap-3 border-t border-subtle pt-2"
                >
                  <dt class="text-muted">Rimborsato</dt>
                  <dd class="tabular font-medium text-warning">
                    {{ money(detail.refunded_total_cents, detail.currency) }}
                  </dd>
                </div>
              }
            </dl>

            <p class="mt-2 text-xs text-muted">
              IVA inclusa: {{ money(detail.tax_cents, detail.currency) }}
            </p>
          </ui-card>

          <ui-card title="Pagamento">
            @if (detail.payment; as payment) {
              <dl class="space-y-2 text-sm">
                <div class="flex items-baseline justify-between gap-3">
                  <dt class="text-muted">Stato</dt>
                  <dd class="font-medium text-strong">{{ paymentLabel(payment.status) }}</dd>
                </div>
                @if (payment.card_brand || payment.card_last4) {
                  <div class="flex items-baseline justify-between gap-3">
                    <dt class="text-muted">Carta</dt>
                    <dd class="text-strong">
                      <span class="capitalize">{{ payment.card_brand ?? 'carta' }}</span>
                      @if (payment.card_last4) {
                        <span class="font-mono">•••• {{ payment.card_last4 }}</span>
                      }
                    </dd>
                  </div>
                } @else if (payment.method) {
                  <div class="flex items-baseline justify-between gap-3">
                    <dt class="text-muted">Metodo</dt>
                    <dd class="text-strong capitalize">{{ payment.method }}</dd>
                  </div>
                }
              </dl>
            } @else {
              <p class="text-sm text-muted">Nessun pagamento registrato per questo ordine.</p>
            }
          </ui-card>

          <ui-card title="Spedizione">
            <dl class="space-y-2 text-sm">
              <div class="flex items-baseline justify-between gap-3">
                <dt class="text-muted">Metodo</dt>
                <dd class="text-right text-strong">{{ shippingLabel(detail.shipping_method) }}</dd>
              </div>

              @if (detail.tracking_number) {
                <div class="flex items-baseline justify-between gap-3">
                  <dt class="text-muted">Tracking</dt>
                  <dd class="text-right">
                    <span class="font-mono text-xs text-strong">{{ detail.tracking_number }}</span>
                    @if (detail.carrier) {
                      <span class="block text-xs text-muted">{{ detail.carrier }}</span>
                    }
                  </dd>
                </div>
              } @else {
                <p class="text-xs text-muted">
                  Il numero di tracking compare qui appena il pacco parte.
                </p>
              }
            </dl>
          </ui-card>

          <ui-card title="Indirizzi">
            <div class="space-y-4 text-sm">
              <div>
                <p class="text-xs font-semibold tracking-wide text-muted uppercase">Spedizione</p>
                <address class="mt-1.5 space-y-0.5 text-default not-italic">
                  <p class="font-medium text-strong">{{ recipient(detail.shipping_address) }}</p>
                  @if (detail.shipping_address.company) {
                    <p>{{ detail.shipping_address.company }}</p>
                  }
                  <p>{{ detail.shipping_address.line1 }}</p>
                  @if (detail.shipping_address.line2) {
                    <p>{{ detail.shipping_address.line2 }}</p>
                  }
                  <p>{{ locality(detail.shipping_address) }}</p>
                  @if (detail.shipping_address.phone) {
                    <p class="text-muted">Tel. {{ detail.shipping_address.phone }}</p>
                  }
                </address>
              </div>

              <div class="border-t border-subtle pt-4">
                <p class="text-xs font-semibold tracking-wide text-muted uppercase">Fatturazione</p>
                @if (sameAddress(detail)) {
                  <p class="mt-1.5 text-muted">Uguale all'indirizzo di spedizione.</p>
                } @else {
                  <address class="mt-1.5 space-y-0.5 text-default not-italic">
                    <p class="font-medium text-strong">{{ recipient(detail.billing_address) }}</p>
                    @if (detail.billing_address.company) {
                      <p>{{ detail.billing_address.company }}</p>
                    }
                    <p>{{ detail.billing_address.line1 }}</p>
                    @if (detail.billing_address.line2) {
                      <p>{{ detail.billing_address.line2 }}</p>
                    }
                    <p>{{ locality(detail.billing_address) }}</p>
                  </address>
                }
              </div>

              <div class="border-t border-subtle pt-4">
                <p class="text-xs font-semibold tracking-wide text-muted uppercase">Contatto</p>
                <p class="mt-1.5 break-all text-default">{{ detail.email }}</p>
              </div>
            </div>
          </ui-card>
        </div>
      </div>

      <!-- Conferma dell'annullamento -->
      <app-confirm-dialog
        [(open)]="cancelOpen"
        title="Annullare l'ordine?"
        confirmLabel="Sì, annulla l'ordine"
        cancelLabel="No, mantienilo"
        destructive
        [loading]="cancelling()"
        [errorMessage]="cancelError()"
        (confirm)="confirmCancel()"
      >
        <p>
          L'ordine <span class="font-mono">{{ detail.number }}</span> verrà annullato e la
          disponibilità degli articoli tornerà in magazzino. Se hai già pagato, il rimborso
          viene avviato dall'assistenza.
        </p>
        <p class="mt-2 text-muted">
          Una volta partita la spedizione l'annullamento non è più possibile: in quel caso resta
          il reso entro 30 giorni.
        </p>
      </app-confirm-dialog>
    }
  `,
})
export class OrderDetailPage {
  /** Parametro di rotta `:number` (binding automatico via `withComponentInputBinding()`). */
  readonly number = input.required<string>();

  private readonly api = inject(OrdersApi);
  private readonly account = inject(AccountStore);
  private readonly toasts = inject(ToastStore);

  private readonly _order = signal<OrderDetail | null>(null);
  private readonly retryTick = signal(0);

  protected readonly order = this._order.asReadonly();
  protected readonly loading = signal(true);
  protected readonly error = signal<ApiErrorInfo | null>(null);

  protected readonly cancelOpen = signal(false);
  protected readonly cancelling = signal(false);
  protected readonly cancelError = signal<string | null>(null);
  protected readonly cancelNotice = signal<string | null>(null);

  protected readonly notFound = computed(
    () => this.error()?.code === 'NOT_FOUND' && this._order() === null,
  );

  // Helper di formattazione: funzioni pure, nessun pipe impuro.
  protected readonly money = formatMoney;
  protected readonly dateTime = formatDateTime;
  protected readonly taxRate = formatTaxRate;
  protected readonly paymentLabel = paymentStatusLabel;
  protected readonly shippingLabel = shippingMethodLabel;

  constructor() {
    // Un solo flusso: cambia il numero di rotta (o si premono «Riprova»/«Annulla») e la
    // richiesta precedente viene annullata da `switchMap`.
    toObservable(computed(() => ({ number: this.number(), tick: this.retryTick() })))
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap(({ number }) =>
          this.api.get(number).pipe(
            catchError((error: unknown) => {
              this.error.set(toApiError(error));
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((order) => {
        if (order) this._order.set(order);
        this.loading.set(false);
      });
  }

  protected itemsCount(detail: OrderDetail): string {
    const count = detail.items.reduce((total, item) => total + item.qty, 0);
    return `${count} ${pluralize(count, 'articolo', 'articoli')}`;
  }

  protected recipient(address: { first_name: string; last_name: string }): string {
    return `${address.first_name} ${address.last_name}`.trim();
  }

  protected locality(address: {
    postal_code: string;
    city: string;
    province: string;
    country_code: string;
  }): string {
    const province = address.province ? ` (${address.province.toUpperCase()})` : '';
    return `${address.postal_code} ${address.city}${province} · ${address.country_code.toUpperCase()}`;
  }

  /** Fatturazione identica alla spedizione: si evita di ripetere sei righe uguali. */
  protected sameAddress(detail: OrderDetail): boolean {
    const a = detail.shipping_address;
    const b = detail.billing_address;
    return (
      a.first_name === b.first_name &&
      a.last_name === b.last_name &&
      a.line1 === b.line1 &&
      (a.line2 ?? '') === (b.line2 ?? '') &&
      a.postal_code === b.postal_code &&
      a.city === b.city &&
      a.province === b.province &&
      a.country_code === b.country_code
    );
  }

  protected retry(): void {
    this.retryTick.update((tick) => tick + 1);
  }

  protected openCancel(): void {
    this.cancelError.set(null);
    this.cancelNotice.set(null);
    this.cancelOpen.set(true);
  }

  protected confirmCancel(): void {
    if (this.cancelling()) return;
    this.cancelling.set(true);
    this.cancelError.set(null);

    this.api.cancel(this.number()).subscribe({
      next: (order) => {
        this.cancelling.set(false);
        this.cancelOpen.set(false);
        this._order.set(order);
        // I contatori del profilo cambiano: l'intestazione dell'area cliente va riletta.
        this.account.reload();
        this.toasts.success(
          'Ordine annullato',
          'La disponibilità degli articoli è tornata in magazzino.',
        );
      },
      error: (error: unknown) => {
        this.cancelling.set(false);
        const info = toApiError(error);

        if (info.code === 'ILLEGAL_TRANSITION') {
          const status = this.statusFromDetails(info);
          const label = status ? `«${orderStatusLabel(status)}»` : 'già avanzato';
          this.cancelOpen.set(false);
          this.cancelNotice.set(
            `Non è più possibile annullare questo ordine: risulta ${label}. Se il pacco è già partito puoi usare il reso entro 30 giorni, scrivendo all'assistenza.`,
          );
          // L'ordine sul server è avanzato: si rilegge, così «Annulla» sparisce da solo.
          this.retry();
          return;
        }

        this.cancelError.set(info.message);
      },
    });
  }

  /** `details.from_status` del 409: dice in che stato si trova davvero l'ordine. */
  private statusFromDetails(info: ApiErrorInfo): string | null {
    const details = info.details as { from_status?: unknown } | undefined;
    return typeof details?.from_status === 'string' ? details.from_status : null;
  }
}
