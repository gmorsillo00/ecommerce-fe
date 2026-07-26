/**
 * Pannello laterale del carrello.
 *
 * Compare quando si aggiunge un articolo: conferma l'azione senza far perdere la pagina del
 * prodotto, che è la differenza fra un carrello che si riempie e un abbandono.
 *
 * Accessibilità, focus trap, blocco dello scroll e animazioni arrivano da `ui-drawer`: qui
 * si mette solo il contenuto. Il pannello si apre in una direzione sola (`CartStore` →
 * `ui-drawer`) e la chiusura risale con `(closed)`, così l'unica verità sullo stato del
 * carrello resta lo store.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink } from '@angular/router';

import { CartStore } from '../state/cart.store';
import type { CartItem } from '../api/models';
import { formatMoney } from '../utils/money';
import { pluralize } from '../utils/labels';
import { UiButton } from '../../shared/ui/button';
import { UiDrawer } from '../../shared/ui/drawer';
import { UiEmptyState } from '../../shared/ui/empty-state';
import { UiPrice } from '../../shared/ui/price';
import { UiQuantityStepper } from '../../shared/ui/quantity-stepper';

@Component({
  selector: 'app-cart-drawer',
  imports: [
    RouterLink,
    NgOptimizedImage,
    UiButton,
    UiDrawer,
    UiEmptyState,
    UiPrice,
    UiQuantityStepper,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer
      [open]="cart.drawerOpen()"
      (closed)="cart.closeDrawer()"
      title="Il tuo carrello"
      [subtitle]="subtitle()"
      side="right"
      size="md"
    >
      @if (freeShippingProgress() !== null) {
        <div class="mb-4">
          @if (cart.hasFreeShipping()) {
            <p class="text-sm text-success">Spedizione gratuita inclusa.</p>
          } @else {
            <p class="text-sm text-muted">
              Aggiungi
              <strong class="text-strong">{{ money(cart.freeShippingMissingCents()) }}</strong>
              per la spedizione gratuita.
            </p>
          }
          <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-sunken">
            <div
              class="h-full rounded-full bg-brand transition-[width] duration-300 motion-reduce:transition-none"
              [style.width.%]="freeShippingProgress()"
            ></div>
          </div>
        </div>
      }

      @if (cart.isEmpty()) {
        <ui-empty-state
          title="Il carrello è vuoto"
          description="Dai un'occhiata alle novità: c'è sempre qualcosa che vale il viaggio."
        >
          <ui-button slot="action" link="/catalogo" (click)="cart.closeDrawer()">
            Esplora il catalogo
          </ui-button>
        </ui-empty-state>
      } @else {
        <ul class="-mx-1 divide-y divide-subtle">
          @for (item of cart.items(); track item.id) {
            <li class="flex gap-3 px-1 py-4 first:pt-0" [class.opacity-60]="isPending(item.id)">
              <a
                [routerLink]="['/prodotto', item.product_slug]"
                class="shrink-0 rounded-lg focus-ring"
                (click)="cart.closeDrawer()"
              >
                @if (item.image_url) {
                  <img
                    [ngSrc]="item.image_url"
                    width="64"
                    height="64"
                    [alt]="item.product_name"
                    class="size-16 rounded-lg object-cover"
                  />
                } @else {
                  <span class="block size-16 rounded-lg bg-surface-sunken" aria-hidden="true"></span>
                }
              </a>

              <div class="min-w-0 flex-1">
                <a
                  [routerLink]="['/prodotto', item.product_slug]"
                  class="block truncate text-sm font-medium text-strong hover:text-brand focus-ring"
                  (click)="cart.closeDrawer()"
                >
                  {{ item.product_name }}
                </a>
                <p class="truncate text-xs text-muted">{{ item.variant_name }}</p>

                @if (isShort(item)) {
                  <p class="mt-1 text-xs text-danger">
                    Solo {{ item.available_qty }} disponibili: riduci la quantità.
                  </p>
                }

                <div class="mt-2 flex items-center justify-between gap-2">
                  <ui-quantity-stepper
                    size="sm"
                    [value]="item.qty"
                    [max]="maxQty(item)"
                    [disabled]="isPending(item.id)"
                    [label]="'Quantità di ' + item.product_name"
                    (changed)="cart.update(item.id, $event)"
                  />
                  <ui-price size="sm" [cents]="item.line_total_cents" [currency]="cart.currency()" />
                </div>
              </div>

              <button
                type="button"
                class="size-8 shrink-0 self-start rounded-lg text-muted transition-colors duration-150 hover:bg-surface-sunken hover:text-strong focus-ring motion-reduce:transition-none"
                [attr.aria-label]="'Rimuovi ' + item.product_name + ' dal carrello'"
                [disabled]="isPending(item.id)"
                (click)="cart.remove(item.id)"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  class="mx-auto size-4"
                  aria-hidden="true"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M9 7V5h6v2m-8 0 1 12h8l1-12" />
                </svg>
              </button>
            </li>
          }
        </ul>
      }

      @if (!cart.isEmpty()) {
        <div slot="footer">
          <dl class="space-y-1.5 text-sm">
            <div class="flex justify-between">
              <dt class="text-muted">Subtotale</dt>
              <dd class="text-default tabular">{{ money(cart.subtotalCents()) }}</dd>
            </div>
            @if (cart.discountCents() > 0) {
              <div class="flex justify-between">
                <dt class="text-muted">
                  Sconto
                  @if (cart.coupon(); as coupon) {
                    <span class="text-xs">({{ coupon.code }})</span>
                  }
                </dt>
                <dd class="text-success tabular">−{{ money(cart.discountCents()) }}</dd>
              </div>
            }
            <div class="flex justify-between">
              <dt class="text-muted">Spedizione</dt>
              <dd class="text-default tabular">
                {{ cart.shippingCents() === 0 ? 'Gratuita' : money(cart.shippingCents()) }}
              </dd>
            </div>
            <div class="flex justify-between border-t border-subtle pt-2 text-base font-semibold">
              <dt class="text-strong">Totale</dt>
              <dd class="text-strong tabular">{{ money(cart.totalCents()) }}</dd>
            </div>
          </dl>
          <p class="mt-1 text-xs text-muted">
            IVA inclusa · {{ money(cart.taxCents()) }} di imposta
          </p>

          <div class="mt-4 grid gap-2">
            <ui-button link="/checkout" full-width (click)="cart.closeDrawer()">
              Vai al pagamento
            </ui-button>
            <ui-button link="/carrello" variant="secondary" full-width (click)="cart.closeDrawer()">
              Vedi il carrello
            </ui-button>
          </div>
        </div>
      }
    </ui-drawer>
  `,
})
export class CartDrawer {
  protected readonly cart = inject(CartStore);

  protected readonly money = formatMoney;

  protected readonly subtitle = computed(() => {
    const count = this.cart.itemCount();
    if (count === 0) return null;
    return `${count} ${pluralize(count, 'articolo', 'articoli')}`;
  });

  /** Soglia della spedizione gratuita, ricavata dai totali già calcolati dal backend. */
  private readonly threshold = computed(() => {
    const totals = this.cart.totals();
    const paid = totals.subtotal_cents - totals.discount_cents;
    return totals.free_shipping_missing_cents > 0
      ? paid + totals.free_shipping_missing_cents
      : paid;
  });

  /** `null` se non c'è nulla da mostrare (carrello vuoto o soglia sconosciuta). */
  protected readonly freeShippingProgress = computed<number | null>(() => {
    if (this.cart.isEmpty()) return null;
    const threshold = this.threshold();
    if (threshold <= 0) return null;
    const paid = this.cart.subtotalCents() - this.cart.discountCents();
    return Math.min(100, Math.round((paid / threshold) * 100));
  });

  protected isPending(itemId: string): boolean {
    return this.cart.pendingItemIds().includes(itemId);
  }

  /** Riga la cui quantità supera la disponibilità attuale. */
  protected isShort(item: CartItem): boolean {
    return item.available_qty < item.qty;
  }

  /** Non si può chiedere più di quanto ce n'è, né più di 99 (limite del contratto). */
  protected maxQty(item: CartItem): number {
    return Math.max(1, Math.min(99, item.available_qty));
  }
}
