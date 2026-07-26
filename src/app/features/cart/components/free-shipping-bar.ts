/**
 * Progress towards free shipping.
 *
 * The threshold is never sent as such by the API: it is rebuilt from the totals
 * (`free_shipping_missing_cents` plus what is already payable), so the bar always
 * agrees with the amount the backend computed — no second source of truth for money.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { formatMoney } from '../../../core/utils/money';

@Component({
  selector: 'app-free-shipping-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="rounded-xl border border-subtle bg-surface-raised p-4">
      @if (reached()) {
        <p class="flex items-center gap-2 text-sm font-medium text-success">
          <svg
            class="size-4 shrink-0"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m3 8.5 3.5 3.5L13 5" />
          </svg>
          Spedizione gratuita inclusa.
        </p>
      } @else {
        <p class="text-sm text-default">
          Ti mancano
          <strong class="font-semibold text-strong tabular">{{ missing() }}</strong>
          per la spedizione gratuita.
        </p>
      }

      <div
        class="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-sunken"
        role="progressbar"
        [attr.aria-valuenow]="percent()"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-label]="'Avanzamento verso la spedizione gratuita'"
      >
        <div
          class="h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
          [class]="reached() ? 'bg-success' : 'bg-brand'"
          [style.width.%]="percent()"
        ></div>
      </div>
    </div>
  `,
})
export class FreeShippingBar {
  /** What the customer is actually paying for goods: `subtotal - discount`. */
  readonly payableCents = input.required<number>();
  /** `free_shipping_missing_cents` from the totals: `0` when already free. */
  readonly missingCents = input.required<number>();
  readonly currency = input('EUR');

  protected readonly reached = computed(() => this.missingCents() <= 0);

  protected readonly missing = computed(() => formatMoney(this.missingCents(), this.currency()));

  protected readonly percent = computed(() => {
    const payable = this.payableCents();
    const threshold = payable + Math.max(0, this.missingCents());
    if (threshold <= 0) return 0;
    return Math.min(100, Math.round((payable / threshold) * 100));
  });
}
