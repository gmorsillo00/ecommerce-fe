/**
 * Order summary, visible at every step.
 *
 * Takes a flat view model instead of `CartItem` or `OrderItem`: the same component
 * serves the checkout (cart lines) and the confirmation page (frozen order lines),
 * and neither has to bend to the other's shape.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';

import type { CartItem, CartTotals, OrderItem } from '../../../core/api/models';
import { formatMoney } from '../../../core/utils/money';
import { pluralize } from '../../../core/utils/labels';

export interface SummaryLine {
  readonly id: string;
  readonly name: string;
  readonly variantName: string;
  readonly imageUrl: string | null;
  readonly qty: number;
  readonly lineTotalCents: number;
}

/** Cart line → summary line. */
export function summaryLineFromCartItem(item: CartItem): SummaryLine {
  return {
    id: item.id,
    name: item.product_name,
    variantName: item.variant_name,
    imageUrl: item.image_url,
    qty: item.qty,
    lineTotalCents: item.line_total_cents,
  };
}

/** Frozen order line → summary line. */
export function summaryLineFromOrderItem(item: OrderItem): SummaryLine {
  return {
    id: item.id,
    name: item.product_name,
    variantName: item.variant_name,
    imageUrl: item.image_url,
    qty: item.qty,
    lineTotalCents: item.line_total_cents,
  };
}

@Component({
  selector: 'app-order-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage],
  host: { class: 'block' },
  template: `
    <section
      class="rounded-2xl border border-subtle bg-surface-raised p-5 shadow-xs"
      aria-labelledby="riepilogo-ordine"
    >
      <div class="flex items-baseline justify-between gap-3">
        <h2 id="riepilogo-ordine" class="text-base font-semibold text-strong">{{ heading() }}</h2>
        <span class="text-xs text-muted">{{ countLabel() }}</span>
      </div>

      <ul class="mt-4 space-y-3">
        @for (line of lines(); track line.id) {
          <li class="flex items-center gap-3">
            <span
              class="relative shrink-0 overflow-hidden rounded-lg bg-surface-sunken"
              aria-hidden="true"
            >
              @if (line.imageUrl) {
                <img
                  [ngSrc]="line.imageUrl"
                  width="48"
                  height="48"
                  alt=""
                  class="size-12 object-cover"
                />
              } @else {
                <span class="block size-12"></span>
              }
            </span>

            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium text-strong">{{ line.name }}</span>
              <span class="block truncate text-xs text-muted">
                {{ line.variantName }} · {{ line.qty }} pz
              </span>
            </span>

            <span class="shrink-0 text-sm text-default tabular">
              {{ money(line.lineTotalCents) }}
            </span>
          </li>
        }
      </ul>

      <dl class="mt-5 space-y-2 border-t border-subtle pt-4 text-sm">
        <div class="flex items-baseline justify-between gap-4">
          <dt class="text-muted">Subtotale</dt>
          <dd class="text-default tabular">{{ money(totals().subtotal_cents) }}</dd>
        </div>

        @if (totals().discount_cents > 0) {
          <div class="flex items-baseline justify-between gap-4">
            <dt class="text-muted">
              Sconto
              @if (couponCode()) {
                <span class="font-mono text-xs uppercase">({{ couponCode() }})</span>
              }
            </dt>
            <dd class="font-medium text-success tabular">−{{ money(totals().discount_cents) }}</dd>
          </div>
        }

        <div class="flex items-baseline justify-between gap-4">
          <dt class="text-muted">
            Spedizione
            @if (shippingLabel()) {
              <span class="block text-xs">{{ shippingLabel() }}</span>
            }
          </dt>
          <dd class="text-default tabular">
            @if (totals().shipping_cents === 0) {
              <span class="font-medium text-success">Gratuita</span>
            } @else {
              {{ money(totals().shipping_cents) }}
            }
          </dd>
        </div>

        <div class="flex items-baseline justify-between gap-4 border-t border-subtle pt-3">
          <dt class="font-semibold text-strong">Totale</dt>
          <dd class="text-lg font-semibold text-strong tabular">
            {{ money(totals().total_cents) }}
          </dd>
        </div>
      </dl>

      <p class="mt-1.5 text-xs text-muted">IVA inclusa: {{ money(totals().tax_cents) }}</p>

      <div class="mt-4 empty:hidden">
        <ng-content />
      </div>
    </section>
  `,
})
export class OrderSummary {
  readonly lines = input<readonly SummaryLine[]>([]);
  readonly totals = input.required<CartTotals>();
  readonly couponCode = input<string | null>(null);
  /** Chosen shipping method, spelled out under «Spedizione». */
  readonly shippingLabel = input<string | null>(null);
  readonly heading = input('Riepilogo ordine');

  protected readonly money = (cents: number): string => formatMoney(cents, this.totals().currency);

  protected readonly countLabel = computed(() => {
    const count = this.lines().reduce((sum, line) => sum + line.qty, 0);
    return `${count} ${pluralize(count, 'articolo', 'articoli')}`;
  });
}
