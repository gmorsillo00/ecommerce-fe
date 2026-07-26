/**
 * Dettaglio ordine lato operatore: tutto quello che serve per rispondere al telefono e per
 * decidere, più le due azioni che cambiano davvero lo stato del mondo (transizione e rimborso).
 *
 * Impostazioni prese:
 * - le righe d'ordine mostrano i dati **congelati** al checkout (nome prodotto, SKU, prezzo
 *   unitario, aliquota): se il listino cambia domani, questo ordine non cambia;
 * - dopo ogni azione la vista si aggiorna con l'ordine che il backend restituisce, non con una
 *   modifica ottimistica: lo stato dell'ordine è una macchina a stati, l'unica verità è la sua;
 * - un 409 su transizione illegale ricarica l'ordine: significa che nel frattempo qualcun
 *   altro (o un webhook) l'ha spostato, e continuare a mostrare lo stato vecchio è peggio
 *   dell'errore stesso.
 */
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { AdminApi } from '../../../core/api/admin.service';
import type { Address, AdminOrderDetail } from '../../../core/api/models';
import {
  formatDateTime,
  formatMoney,
  formatTaxRate,
  paymentStatusLabel,
  shippingMethodLabel,
  toApiError,
} from '../../../core/utils';
import { UiButton, UiCard, UiSkeleton } from '../../../shared/ui';
import { AdminStore } from '../admin.store';
import { AdminOrderTimeline } from '../components/admin-order-timeline';
import { AdminRefundDialog } from '../components/admin-refund-dialog';
import { AdminPaymentBadge, AdminStatusBadge } from '../components/admin-status-badge';
import { AdminTransitionDialog } from '../components/admin-transition-dialog';

@Component({
  selector: 'app-admin-order-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    UiButton,
    UiCard,
    UiSkeleton,
    AdminOrderTimeline,
    AdminPaymentBadge,
    AdminRefundDialog,
    AdminStatusBadge,
    AdminTransitionDialog,
  ],
  host: { class: 'block' },
  template: `
    <a
      routerLink="/admin/ordini"
      class="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline focus-ring"
    >
      <svg
        class="size-3.5"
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

    @if (failed()) {
      <div class="mt-3 rounded-xl border border-subtle bg-surface-raised p-6 text-center">
        <p class="text-sm font-medium text-strong">Ordine non trovato</p>
        <p class="mt-1 text-sm text-muted">{{ errorMessage() }}</p>
        <ui-button class="mt-4" size="sm" variant="secondary" [link]="['/admin/ordini']">
          Torna alla lista
        </ui-button>
      </div>
    } @else if (order(); as order) {
      <!-- Intestazione: identità, stato, azioni -->
      <div class="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div class="min-w-0">
          <h2 class="flex flex-wrap items-center gap-2 text-lg font-semibold text-strong">
            {{ order.number }}
            <app-admin-status-badge [status]="order.status" size="md" />
          </h2>
          <p class="text-xs text-muted">
            Ordinato il {{ when(order.placed_at) }} ·
            {{ order.items.length }} {{ order.items.length === 1 ? 'riga' : 'righe' }} ·
            {{ shippingLabel(order.shipping_method) }}
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <ui-button size="sm" variant="secondary" (click)="transitionOpen.set(true)">
            Cambia stato
          </ui-button>
          <ui-button
            size="sm"
            variant="ghost"
            [disabled]="refundable(order) <= 0"
            (click)="refundOpen.set(true)"
          >
            Rimborsa
          </ui-button>
        </div>
      </div>

      <div class="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <!-- Colonna principale -->
        <div class="space-y-3 lg:col-span-2">
          <ui-card title="Articoli" [subtitle]="'Prezzi congelati al momento del checkout'">
            <div class="overflow-x-auto">
              <table class="w-full border-collapse text-sm">
                <thead class="text-xs font-medium tracking-wide text-muted uppercase">
                  <tr>
                    <th scope="col" class="pb-2 text-left">Prodotto</th>
                    <th scope="col" class="pb-2 text-right">Prezzo</th>
                    <th scope="col" class="pb-2 text-right">Qtà</th>
                    <th scope="col" class="pb-2 text-right">IVA</th>
                    <th scope="col" class="pb-2 text-right">Totale</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of order.items; track item.id) {
                    <tr class="border-t border-subtle">
                      <td class="py-2">
                        <div class="flex items-center gap-2">
                          <span
                            class="size-9 shrink-0 overflow-hidden rounded-md border border-subtle bg-surface-sunken"
                          >
                            @if (item.image_url) {
                              <img
                                [src]="item.image_url"
                                alt=""
                                class="size-full object-cover"
                                width="36"
                                height="36"
                                loading="lazy"
                                decoding="async"
                              />
                            }
                          </span>
                          <span class="min-w-0">
                            @if (item.product_slug) {
                              <a
                                [routerLink]="['/prodotto', item.product_slug]"
                                class="block truncate font-medium text-strong hover:text-brand focus-ring"
                                >{{ item.product_name }}</a
                              >
                            } @else {
                              <span class="block truncate font-medium text-strong">{{
                                item.product_name
                              }}</span>
                            }
                            <span class="block truncate text-xs text-muted"
                              >{{ item.variant_name }} · {{ item.sku }}</span
                            >
                          </span>
                        </div>
                      </td>
                      <td class="py-2 text-right tabular">
                        {{ money(item.unit_price_cents, order.currency) }}
                      </td>
                      <td class="py-2 text-right tabular">{{ item.qty }}</td>
                      <td class="py-2 text-right text-muted tabular">
                        {{ tax(item.tax_rate_bp) }}
                      </td>
                      <td class="py-2 text-right font-semibold text-strong tabular">
                        {{ money(item.line_total_cents, order.currency) }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <dl class="mt-3 space-y-1 border-t border-subtle pt-3 text-sm">
              <div class="flex justify-between">
                <dt class="text-muted">Subtotale</dt>
                <dd class="tabular">{{ money(order.subtotal_cents, order.currency) }}</dd>
              </div>
              @if (order.discount_cents > 0) {
                <div class="flex justify-between">
                  <dt class="text-muted">
                    Sconto
                    @if (order.coupon_code) {
                      <span class="text-xs">({{ order.coupon_code }})</span>
                    }
                  </dt>
                  <dd class="text-success tabular">
                    −{{ money(order.discount_cents, order.currency) }}
                  </dd>
                </div>
              }
              <div class="flex justify-between">
                <dt class="text-muted">Spedizione</dt>
                <dd class="tabular">{{ money(order.shipping_cents, order.currency) }}</dd>
              </div>
              <div class="flex justify-between text-xs text-muted">
                <dt>di cui IVA</dt>
                <dd class="tabular">{{ money(order.tax_cents, order.currency) }}</dd>
              </div>
              <div class="flex justify-between border-t border-subtle pt-1 text-base font-semibold">
                <dt class="text-strong">Totale</dt>
                <dd class="text-strong tabular">{{ money(order.total_cents, order.currency) }}</dd>
              </div>
              @if (order.refunded_total_cents > 0) {
                <div class="flex justify-between text-sm">
                  <dt class="text-muted">Rimborsato</dt>
                  <dd class="text-danger tabular">
                    −{{ money(order.refunded_total_cents, order.currency) }}
                  </dd>
                </div>
                <div class="flex justify-between text-sm">
                  <dt class="text-muted">Residuo rimborsabile</dt>
                  <dd class="tabular">{{ money(refundable(order), order.currency) }}</dd>
                </div>
              }
            </dl>
          </ui-card>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ui-card title="Spedizione">
              <address class="text-sm not-italic">
                <span class="block font-medium text-strong">{{ fullName(order.shipping_address) }}</span>
                @if (order.shipping_address.company) {
                  <span class="block text-muted">{{ order.shipping_address.company }}</span>
                }
                <span class="block">{{ order.shipping_address.line1 }}</span>
                @if (order.shipping_address.line2) {
                  <span class="block">{{ order.shipping_address.line2 }}</span>
                }
                <span class="block"
                  >{{ order.shipping_address.postal_code }} {{ order.shipping_address.city }} ({{
                    order.shipping_address.province
                  }}) · {{ order.shipping_address.country_code }}</span
                >
                @if (order.shipping_address.phone) {
                  <a
                    [href]="'tel:' + order.shipping_address.phone"
                    class="mt-1 block text-brand hover:underline focus-ring"
                    >{{ order.shipping_address.phone }}</a
                  >
                }
              </address>

              <dl class="mt-3 space-y-1 border-t border-subtle pt-3 text-sm">
                <div class="flex justify-between gap-2">
                  <dt class="text-muted">Metodo</dt>
                  <dd class="text-right">{{ shippingLabel(order.shipping_method) }}</dd>
                </div>
                <div class="flex justify-between gap-2">
                  <dt class="text-muted">Tracking</dt>
                  <dd class="text-right">
                    @if (order.tracking_number) {
                      <span class="font-medium text-strong">{{ order.tracking_number }}</span>
                      <span class="block text-xs text-muted">{{ order.carrier }}</span>
                    } @else {
                      <span class="text-muted">—</span>
                    }
                  </dd>
                </div>
                @if (order.shipped_at) {
                  <div class="flex justify-between gap-2">
                    <dt class="text-muted">Spedito il</dt>
                    <dd class="text-right">{{ when(order.shipped_at) }}</dd>
                  </div>
                }
                @if (order.delivered_at) {
                  <div class="flex justify-between gap-2">
                    <dt class="text-muted">Consegnato il</dt>
                    <dd class="text-right">{{ when(order.delivered_at) }}</dd>
                  </div>
                }
              </dl>
            </ui-card>

            <ui-card title="Fatturazione">
              <address class="text-sm not-italic">
                <span class="block font-medium text-strong">{{ fullName(order.billing_address) }}</span>
                @if (order.billing_address.company) {
                  <span class="block text-muted">{{ order.billing_address.company }}</span>
                }
                <span class="block">{{ order.billing_address.line1 }}</span>
                @if (order.billing_address.line2) {
                  <span class="block">{{ order.billing_address.line2 }}</span>
                }
                <span class="block"
                  >{{ order.billing_address.postal_code }} {{ order.billing_address.city }} ({{
                    order.billing_address.province
                  }}) · {{ order.billing_address.country_code }}</span
                >
              </address>

              <dl class="mt-3 space-y-1 border-t border-subtle pt-3 text-sm">
                <div class="flex items-center justify-between gap-2">
                  <dt class="text-muted">Pagamento</dt>
                  <dd><app-admin-payment-badge [status]="order.payment?.status ?? null" /></dd>
                </div>
                @if (order.payment; as payment) {
                  <div class="flex justify-between gap-2">
                    <dt class="text-muted">Metodo</dt>
                    <dd class="text-right">
                      {{ payment.method ?? '—' }}
                      @if (payment.card_brand) {
                        <span class="text-xs text-muted"
                          >{{ payment.card_brand }} ····{{ payment.card_last4 }}</span
                        >
                      }
                    </dd>
                  </div>
                  <div class="flex justify-between gap-2">
                    <dt class="text-muted">Stato tecnico</dt>
                    <dd class="text-right text-xs text-muted">
                      {{ paymentLabel(payment.status) }}
                    </dd>
                  </div>
                }
                @if (order.paid_at) {
                  <div class="flex justify-between gap-2">
                    <dt class="text-muted">Incassato il</dt>
                    <dd class="text-right">{{ when(order.paid_at) }}</dd>
                  </div>
                }
              </dl>
            </ui-card>
          </div>
        </div>

        <!-- Colonna laterale -->
        <div class="space-y-3">
          <ui-card title="Cliente">
            <p class="text-sm font-medium text-strong">
              {{ order.customer?.full_name ?? fullName(order.shipping_address) }}
            </p>
            <a
              [href]="'mailto:' + order.email"
              class="block truncate text-sm text-brand hover:underline focus-ring"
              >{{ order.email }}</a
            >
            @if (order.customer; as customer) {
              <p class="mt-1 text-xs text-muted">
                Account registrato · dal {{ when(customer.created_at) }}
              </p>
              <a
                routerLink="/admin/clienti"
                [queryParams]="{ q: customer.email }"
                class="mt-2 inline-block text-xs font-medium text-brand hover:underline focus-ring"
                >Scheda cliente</a
              >
            } @else {
              <p class="mt-1 text-xs text-muted">Ordine da ospite: nessun account collegato.</p>
            }

            @if (order.customer_note) {
              <div class="mt-3 border-t border-subtle pt-3">
                <p class="text-xs font-medium tracking-wide text-muted uppercase">
                  Nota del cliente
                </p>
                <p class="mt-1 text-sm text-default">{{ order.customer_note }}</p>
              </div>
            }

            <div class="mt-3 border-t border-subtle pt-3">
              <p class="text-xs font-medium tracking-wide text-muted uppercase">Nota interna</p>
              @if (order.internal_note) {
                <p class="mt-1 text-sm text-default">{{ order.internal_note }}</p>
              } @else {
                <p class="mt-1 text-sm text-muted">Nessuna nota interna.</p>
              }
            </div>
          </ui-card>

          <ui-card title="Storico" subtitle="Registro degli eventi, dal più recente">
            <app-admin-order-timeline [events]="order.events" />
          </ui-card>
        </div>
      </div>

      <!-- Azioni operative -->
      <app-admin-transition-dialog
        [(open)]="transitionOpen"
        [order]="order"
        (updated)="onUpdated($event)"
        (conflict)="reload()"
      />
      <app-admin-refund-dialog
        [(open)]="refundOpen"
        [order]="order"
        (updated)="onUpdated($event)"
      />
    } @else {
      <div class="mt-3 space-y-3">
        <ui-skeleton variant="rect" height="3rem" />
        <ui-skeleton variant="rect" height="18rem" />
      </div>
    }
  `,
})
export class AdminOrderDetailPage {
  private readonly api = inject(AdminApi);
  private readonly store = inject(AdminStore);

  /** Dal parametro di rotta `:number` via `withComponentInputBinding()`. */
  readonly orderNumber = input.required<string>({ alias: 'number' });

  protected readonly transitionOpen = signal(false);
  protected readonly refundOpen = signal(false);

  private readonly orderRes = rxResource({
    params: () => this.orderNumber(),
    stream: ({ params }) => this.api.getOrder(params),
  });

  /** Ordine restituito dall'ultima azione: vince sulla risorsa fino al prossimo caricamento. */
  private readonly patched = signal<AdminOrderDetail | null>(null);

  protected readonly order = computed<AdminOrderDetail | null>(() => {
    const fresh = this.patched();
    if (fresh && fresh.number === this.orderNumber()) return fresh;
    return this.orderRes.hasValue() ? this.orderRes.value() : null;
  });

  protected readonly failed = computed(() => this.orderRes.error() !== undefined);

  protected readonly errorMessage = computed(() => {
    const error = this.orderRes.error();
    return error ? toApiError(error).message : '';
  });

  protected refundable(order: AdminOrderDetail): number {
    return Math.max(0, order.total_cents - order.refunded_total_cents);
  }

  protected onUpdated(order: AdminOrderDetail): void {
    this.patched.set(order);
    // I riquadri operativi della dashboard cambiano con questa azione: che li ritrovi giusti.
    this.store.reloadOperations();
  }

  protected reload(): void {
    this.patched.set(null);
    this.orderRes.reload();
  }

  protected when(iso: string): string {
    return formatDateTime(iso);
  }

  protected money(cents: number, currency: string): string {
    return formatMoney(cents, currency);
  }

  protected tax(bp: number): string {
    return formatTaxRate(bp);
  }

  protected fullName(address: Address): string {
    return `${address.first_name} ${address.last_name}`.trim();
  }

  protected shippingLabel(method: string): string {
    return shippingMethodLabel(method);
  }

  protected paymentLabel(status: string): string {
    return paymentStatusLabel(status);
  }
}
