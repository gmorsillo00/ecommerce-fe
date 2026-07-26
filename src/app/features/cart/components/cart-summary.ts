/**
 * Cart totals plus the call to action.
 *
 * Every figure comes from `CartTotals`: the frontend never recomputes money, it
 * only formats it. VAT is shown as «inclusa» because the contract states that
 * `tax_cents` is extracted from the total, not added on top.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { CartCoupon, CartTotals } from '../../../core/api/models';
import { formatMoney, formatTaxRate } from '../../../core/utils/money';
import { pluralize } from '../../../core/utils/labels';
import { UiButton } from '../../../shared/ui/button';

@Component({
  selector: 'app-cart-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton],
  host: { class: 'block' },
  template: `
    <section
      class="rounded-2xl border border-subtle bg-surface-raised p-5 shadow-xs"
      aria-labelledby="riepilogo-carrello"
    >
      <h2 id="riepilogo-carrello" class="text-base font-semibold text-strong">Riepilogo</h2>
      <p class="mt-0.5 text-xs text-muted">
        {{ itemCount() }} {{ pluralLabel() }} nel carrello
      </p>

      <dl class="mt-4 space-y-2 text-sm">
        <div class="flex items-baseline justify-between gap-4">
          <dt class="text-muted">Subtotale</dt>
          <dd class="text-default tabular">{{ money(totals().subtotal_cents) }}</dd>
        </div>

        @if (totals().discount_cents > 0) {
          <div class="flex items-baseline justify-between gap-4">
            <dt class="text-muted">
              Sconto
              @if (coupon(); as applied) {
                <span class="font-mono text-xs uppercase">({{ applied.code }})</span>
              }
            </dt>
            <dd class="font-medium text-success tabular">
              −{{ money(totals().discount_cents) }}
            </dd>
          </div>
        }

        <div class="flex items-baseline justify-between gap-4">
          <dt class="text-muted">Spedizione</dt>
          <dd class="text-default tabular">
            @if (totals().shipping_cents === 0) {
              <span class="font-medium text-success">Gratuita</span>
            } @else {
              {{ money(totals().shipping_cents) }}
            }
          </dd>
        </div>

        <div
          class="flex items-baseline justify-between gap-4 border-t border-subtle pt-3 text-base"
        >
          <dt class="font-semibold text-strong">Totale</dt>
          <dd class="text-lg font-semibold text-strong tabular">
            {{ money(totals().total_cents) }}
          </dd>
        </div>
      </dl>

      <p class="mt-1.5 text-xs text-muted">
        IVA inclusa: {{ money(totals().tax_cents) }}
        @if (taxRateBp() !== null) {
          <span>({{ taxRate() }})</span>
        }
      </p>

      <div class="mt-5 grid gap-2">
        <ui-button
          size="lg"
          fullWidth
          [disabled]="blocked() || itemCount() === 0"
          [loading]="busy()"
          (click)="checkout.emit()"
        >
          Vai al pagamento
        </ui-button>
        <ui-button variant="ghost" link="/catalogo" fullWidth>Continua lo shopping</ui-button>
      </div>

      @if (blocked()) {
        <p class="mt-3 text-xs font-medium text-warning" role="alert">
          Sistema le quantità evidenziate qui accanto per poter procedere.
        </p>
      }

      <ul class="mt-5 space-y-2 border-t border-subtle pt-4 text-xs text-muted">
        <li class="flex items-center gap-2">
          <svg
            class="size-3.5 shrink-0 text-success"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m3 8.5 3.5 3.5L13 5" />
          </svg>
          Reso gratuito entro 30 giorni
        </li>
        <li class="flex items-center gap-2">
          <svg
            class="size-3.5 shrink-0 text-success"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m3 8.5 3.5 3.5L13 5" />
          </svg>
          Pagamento protetto, nessun dato di carta conservato
        </li>
      </ul>

      <div class="mt-4 border-t border-subtle pt-4 empty:hidden">
        <ng-content />
      </div>
    </section>
  `,
})
export class CartSummary {
  readonly totals = input.required<CartTotals>();
  readonly itemCount = input.required<number>();
  readonly coupon = input<CartCoupon | null>(null);
  /** VAT rate of the first line, when the whole cart shares one. */
  readonly taxRateBp = input<number | null>(null);
  readonly busy = input(false);
  /** A line whose quantity exceeds availability stops the checkout. */
  readonly blocked = input(false);

  readonly checkout = output<void>();

  protected readonly money = (cents: number): string =>
    formatMoney(cents, this.totals().currency);

  protected readonly taxRate = computed(() => formatTaxRate(this.taxRateBp()));

  protected readonly pluralLabel = computed(() =>
    pluralize(this.itemCount(), 'articolo', 'articoli'),
  );
}
