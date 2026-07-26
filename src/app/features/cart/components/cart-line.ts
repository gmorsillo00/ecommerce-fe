/**
 * One cart row: picture, name, variant, unit price, quantity, line total.
 *
 * Purely presentational. The quantity shown comes from the outside (`qty`), not
 * from `item.qty`: that is what lets the page paint the new value the instant the
 * user clicks and put the server value back if the request is refused.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink } from '@angular/router';

import type { CartItem } from '../../../core/api/models';
import { formatMoney } from '../../../core/utils/money';
import { UiPrice } from '../../../shared/ui/price';
import { UiQuantityStepper } from '../../../shared/ui/quantity-stepper';

@Component({
  selector: 'app-cart-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, RouterLink, UiPrice, UiQuantityStepper],
  host: { class: 'block' },
  template: `
    <div
      class="flex gap-4 py-5 transition-opacity duration-150 motion-reduce:transition-none"
      [class.opacity-50]="pending()"
    >
      <a
        [routerLink]="['/prodotto', item().product_slug]"
        class="shrink-0 overflow-hidden rounded-xl bg-surface-sunken focus-ring"
        [attr.aria-label]="item().product_name"
        tabindex="-1"
      >
        @if (item().image_url) {
          <img
            [ngSrc]="item().image_url!"
            width="112"
            height="112"
            [alt]="item().product_name"
            class="size-20 object-cover sm:size-28"
          />
        } @else {
          <span class="block size-20 sm:size-28" aria-hidden="true"></span>
        }
      </a>

      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <a
              [routerLink]="['/prodotto', item().product_slug]"
              class="block font-medium text-strong hover:text-brand focus-ring"
            >
              {{ item().product_name }}
            </a>
            <p class="mt-0.5 truncate text-sm text-muted">
              {{ item().variant_name }}
              <span class="text-subtle" aria-hidden="true">·</span>
              <span class="text-xs">{{ item().sku }}</span>
            </p>
          </div>

          <button
            type="button"
            class="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-sunken hover:text-danger focus-ring motion-reduce:transition-none"
            [attr.aria-label]="'Rimuovi ' + item().product_name + ' dal carrello'"
            [disabled]="pending()"
            (click)="removed.emit()"
          >
            <svg
              class="size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M9 7V5h6v2m-8 0 1 12h8l1-12" />
            </svg>
          </button>
        </div>

        @if (shortfall() > 0) {
          <p
            class="mt-1 flex items-start gap-1.5 rounded-lg bg-warning-subtle px-2.5 py-1.5 text-xs font-medium text-warning"
            role="status"
          >
            <svg
              class="mt-px size-3.5 shrink-0"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                d="M7.13 2.4a1 1 0 0 1 1.74 0l5.2 9.1A1 1 0 0 1 13.2 13H2.8a1 1 0 0 1-.87-1.5l5.2-9.1Zm1.62 3.35h-1.5v3.5h1.5v-3.5Zm0 4.5h-1.5v1.5h1.5v-1.5Z"
              />
            </svg>
            <span>
              @if (item().available_qty === 0) {
                Non più disponibile: rimuovi l’articolo per completare l’ordine.
              } @else {
                Ne restano solo {{ item().available_qty }}: riduci la quantità per procedere.
              }
            </span>
          </p>
        }

        <div class="mt-auto flex flex-wrap items-end justify-between gap-3 pt-3">
          <div class="flex items-center gap-3">
            <ui-quantity-stepper
              size="sm"
              [value]="qty()"
              [max]="maxQty()"
              [disabled]="pending() || item().available_qty === 0"
              [label]="'Quantità di ' + item().product_name"
              (changed)="qtyChanged.emit($event)"
            />
            <span class="text-xs text-muted tabular">
              {{ unitPrice() }} / pz
            </span>
          </div>

          <ui-price [cents]="item().line_total_cents" [currency]="currency()" />
        </div>
      </div>
    </div>
  `,
})
export class CartLine {
  readonly item = input.required<CartItem>();
  /** Quantity to display: optimistic value while the request is in flight. */
  readonly qty = input.required<number>();
  readonly currency = input('EUR');
  readonly pending = input(false);

  readonly qtyChanged = output<number>();
  readonly removed = output<void>();

  protected readonly unitPrice = computed(() =>
    formatMoney(this.item().unit_price_cents, this.currency()),
  );

  /** Availability may have dropped below what is in the cart while shopping. */
  protected readonly shortfall = computed(() => {
    const item = this.item();
    return Math.max(0, item.qty - item.available_qty);
  });

  /** Never more than what exists, never more than the 99 the contract allows. */
  protected readonly maxQty = computed(() => Math.max(1, Math.min(99, this.item().available_qty)));
}
