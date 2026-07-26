/**
 * Cart page.
 *
 * Three things happen here that do not happen in the drawer:
 *
 * 1. **Optimistic quantity with rollback.** The new number appears on click; if
 *    the server refuses (`OUT_OF_STOCK`) the previous one comes back. The
 *    optimistic value lives in this page, not in `CartStore`, so a refusal never
 *    leaves the shared state lying about what the backend holds.
 * 2. **Undoable removal.** Deleting a line is one click and one mistake away, so
 *    the removed line is kept for a few seconds and can be put back with the
 *    quantity it had.
 * 3. **Availability is re-read on arrival.** Stock moves while people browse;
 *    finding out at the payment step is the worst possible moment.
 */
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import type { CartItem, Uuid } from '../../../core/api/models';
import { CartStore } from '../../../core/state/cart.store';
import { ToastStore } from '../../../core/state/toast.store';
import { toApiError } from '../../../core/utils/api-error';
import { pluralize } from '../../../core/utils/labels';
import { formatMoney } from '../../../core/utils/money';
import { UiBreadcrumb, type UiBreadcrumbItem } from '../../../shared/ui/breadcrumb';
import { UiButton } from '../../../shared/ui/button';
import { UiEmptyState } from '../../../shared/ui/empty-state';
import { UiSkeleton } from '../../../shared/ui/skeleton';
import { CartLine } from '../components/cart-line';
import { CartSummary } from '../components/cart-summary';
import { CouponForm } from '../components/coupon-form';
import { FreeShippingBar } from '../components/free-shipping-bar';

/** How long the «annulla» offer stays on screen after a removal. */
const UNDO_WINDOW_MS = 9000;

interface RemovedLine {
  variantId: Uuid;
  productName: string;
  qty: number;
}

@Component({
  selector: 'app-cart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    UiBreadcrumb,
    UiButton,
    UiEmptyState,
    UiSkeleton,
    CartLine,
    CartSummary,
    CouponForm,
    FreeShippingBar,
  ],
  host: { class: 'block' },
  template: `
    <div class="container-page py-8 lg:py-12">
      <ui-breadcrumb [items]="crumbs" />

      <header class="mt-4 flex flex-wrap items-baseline justify-between gap-3">
        <h1 class="text-2xl font-semibold tracking-tight text-strong sm:text-3xl">
          Il tuo carrello
        </h1>
        @if (!cart.isEmpty()) {
          <p class="text-sm text-muted">
            {{ cart.itemCount() }} {{ itemLabel() }} ·
            {{ cart.lineCount() }} {{ lineLabel() }}
          </p>
        }
      </header>

      @if (removed(); as undo) {
        <div
          class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-surface-sunken px-4 py-3"
          role="status"
        >
          <p class="text-sm text-default">
            <strong class="font-medium text-strong">{{ undo.productName }}</strong>
            rimosso dal carrello.
          </p>
          <ui-button variant="link" size="sm" [loading]="restoring()" (click)="undoRemove()">
            Annulla rimozione
          </ui-button>
        </div>
      }

      @if (loadingFirstTime()) {
        <div class="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div class="space-y-5">
            @for (placeholder of skeletons; track placeholder) {
              <div class="flex gap-4">
                <ui-skeleton variant="rect" width="7rem" height="7rem" />
                <div class="flex-1 space-y-3 py-1">
                  <ui-skeleton [lines]="2" />
                  <ui-skeleton variant="rect" width="9rem" height="2.25rem" />
                </div>
              </div>
            }
          </div>
          <ui-skeleton variant="rect" height="22rem" />
        </div>
      } @else if (cart.isEmpty()) {
        <ui-empty-state
          class="mt-8"
          title="Il carrello è vuoto"
          description="Nulla è ancora finito qui dentro. Il catalogo è pieno di oggetti che durano: parti da lì."
        >
          <ui-button slot="action" size="lg" link="/catalogo">Scopri il catalogo</ui-button>
          <ui-button slot="action" variant="secondary" size="lg" link="/">
            Torna alla home
          </ui-button>
        </ui-empty-state>
      } @else {
        <div class="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div class="min-w-0">
            @if (cart.hasStockIssues()) {
              <div
                class="mb-5 rounded-xl border border-warning/30 bg-warning-subtle px-4 py-3"
                role="alert"
              >
                <p class="text-sm font-medium text-warning">
                  La disponibilità di
                  {{ cart.unavailableItems().length }}
                  {{ unavailableLabel() }} è cambiata.
                </p>
                <p class="mt-0.5 text-xs text-warning">
                  Riduci le quantità segnalate qui sotto per completare l’ordine.
                </p>
              </div>
            }

            <ul class="divide-y divide-subtle border-y border-subtle">
              @for (item of cart.items(); track item.id) {
                <li>
                  <app-cart-line
                    [item]="item"
                    [qty]="displayQty(item)"
                    [currency]="cart.currency()"
                    [pending]="isPending(item.id)"
                    (qtyChanged)="changeQty(item, $event)"
                    (removed)="remove(item)"
                  />
                </li>
              }
            </ul>

            <div class="mt-6">
              <app-free-shipping-bar
                [payableCents]="payableCents()"
                [missingCents]="cart.freeShippingMissingCents()"
                [currency]="cart.currency()"
              />
            </div>

            <p class="mt-6 text-sm text-muted">
              Hai cambiato idea?
              <a class="font-medium text-brand hover:text-brand-hover focus-ring" routerLink="/catalogo">
                Continua a esplorare il catalogo
              </a>
              — il carrello resta dov’è.
            </p>
          </div>

          <aside class="lg:sticky lg:top-24">
            <app-cart-summary
              [totals]="cart.totals()"
              [itemCount]="cart.itemCount()"
              [coupon]="cart.coupon()"
              [taxRateBp]="taxRateBp()"
              [busy]="cart.loading()"
              [blocked]="cart.hasStockIssues()"
              (checkout)="goToCheckout()"
            >
              <app-coupon-form
                [coupon]="cart.coupon()"
                [busy]="couponBusy()"
                [serverError]="couponError()"
                (applied)="applyCoupon($event)"
                (removed)="removeCoupon()"
              />
            </app-cart-summary>
          </aside>
        </div>
      }
    </div>
  `,
})
export class CartPage {
  protected readonly cart = inject(CartStore);
  private readonly toasts = inject(ToastStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly crumbs: readonly UiBreadcrumbItem[] = [
    { label: 'Home', link: '/' },
    { label: 'Carrello' },
  ];

  protected readonly skeletons = [1, 2, 3];

  /** Quantities painted before the server has answered, by cart item id. */
  private readonly optimistic = signal<ReadonlyMap<Uuid, number>>(new Map());
  protected readonly removed = signal<RemovedLine | null>(null);
  protected readonly restoring = signal(false);
  protected readonly couponBusy = signal(false);
  protected readonly couponError = signal<string | null>(null);
  private undoTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * A saved token with no cart yet means the first read is still in flight: the
   * empty state would be wrong, so the shape of the content is shown instead.
   */
  protected readonly loadingFirstTime = computed(
    () => this.cart.cart() === null && this.cart.token() !== null,
  );

  protected readonly payableCents = computed(
    () => this.cart.subtotalCents() - this.cart.discountCents(),
  );

  /** One rate for the whole cart in this shop: taken from the first line. */
  protected readonly taxRateBp = computed(() => this.cart.items()[0]?.tax_rate_bp ?? null);

  protected readonly itemLabel = computed(() =>
    pluralize(this.cart.itemCount(), 'articolo', 'articoli'),
  );
  protected readonly lineLabel = computed(() =>
    pluralize(this.cart.lineCount(), 'riga', 'righe'),
  );
  protected readonly unavailableLabel = computed(() =>
    pluralize(this.cart.unavailableItems().length, 'articolo', 'articoli'),
  );

  constructor() {
    // Availability changes while people browse: re-read it when the page opens.
    // Only if a cart already exists — landing here must never create an empty one.
    afterNextRender(() => {
      if (this.cart.cart() !== null) {
        this.cart.refresh().subscribe({ error: () => undefined });
      }
    });

    this.destroyRef.onDestroy(() => this.clearUndoTimer());
  }

  // ── Quantity ─────────────────────────────────────────────────────────────

  protected displayQty(item: CartItem): number {
    return this.optimistic().get(item.id) ?? item.qty;
  }

  protected isPending(itemId: Uuid): boolean {
    return this.cart.pendingItemIds().includes(itemId);
  }

  protected changeQty(item: CartItem, qty: number): void {
    if (qty === item.qty) return;
    if (qty <= 0) {
      this.remove(item);
      return;
    }

    this.setOptimistic(item.id, qty);
    this.cart.update(item.id, qty).subscribe({
      // Success or failure, the optimistic value goes away: from here on the only
      // truth is what the store holds. On failure that means the old quantity.
      next: () => this.clearOptimistic(item.id),
      error: () => this.clearOptimistic(item.id),
    });
  }

  private setOptimistic(itemId: Uuid, qty: number): void {
    this.optimistic.update((current) => {
      const next = new Map(current);
      next.set(itemId, qty);
      return next;
    });
  }

  private clearOptimistic(itemId: Uuid): void {
    this.optimistic.update((current) => {
      if (!current.has(itemId)) return current;
      const next = new Map(current);
      next.delete(itemId);
      return next;
    });
  }

  // ── Removal with undo ────────────────────────────────────────────────────

  protected remove(item: CartItem): void {
    const snapshot: RemovedLine = {
      variantId: item.variant_id,
      productName: item.product_name,
      qty: item.qty,
    };

    this.cart.remove(item.id).subscribe({
      next: () => {
        this.clearOptimistic(item.id);
        this.offerUndo(snapshot);
      },
      error: () => this.clearOptimistic(item.id),
    });
  }

  private offerUndo(line: RemovedLine): void {
    this.removed.set(line);
    this.clearUndoTimer();
    // Browser only: a pending timer on the server delays SSR stabilisation.
    if (typeof setTimeout !== 'undefined') {
      this.undoTimer = setTimeout(() => this.removed.set(null), UNDO_WINDOW_MS);
    }
  }

  protected undoRemove(): void {
    const line = this.removed();
    if (!line || this.restoring()) return;

    this.restoring.set(true);
    this.cart.add(line.variantId, line.qty, { openDrawer: false }).subscribe({
      next: () => {
        this.restoring.set(false);
        this.removed.set(null);
        this.clearUndoTimer();
      },
      error: () => this.restoring.set(false),
    });
  }

  private clearUndoTimer(): void {
    if (this.undoTimer !== null) {
      clearTimeout(this.undoTimer);
      this.undoTimer = null;
    }
  }

  // ── Coupon ───────────────────────────────────────────────────────────────

  protected applyCoupon(code: string): void {
    this.couponBusy.set(true);
    this.couponError.set(null);
    this.cart.applyCoupon(code).subscribe({
      next: () => this.couponBusy.set(false),
      error: (error: unknown) => {
        this.couponBusy.set(false);
        this.couponError.set(this.couponMessage(code, error));
      },
    });
  }

  /**
   * `COUPON_INVALID` carries the real reason (expired, minimum not reached, already
   * used): the backend message is better than anything invented here, so it is
   * shown as is and only enriched with what is still missing to reach the minimum.
   */
  private couponMessage(code: string, error: unknown): string {
    const info = toApiError(error);
    if (info.code !== 'COUPON_INVALID') return info.message;

    const details = (info.details ?? {}) as {
      min_subtotal_cents?: number;
      subtotal_cents?: number;
    };
    const minimum = details.min_subtotal_cents;
    const subtotal = details.subtotal_cents;

    if (typeof minimum === 'number' && typeof subtotal === 'number' && minimum > subtotal) {
      const missing = formatMoney(minimum - subtotal, this.cart.currency());
      return `Codice «${code}»: serve un ordine di almeno ${formatMoney(minimum, this.cart.currency())} — ti mancano ${missing}.`;
    }
    return `Codice «${code}»: ${info.message}`;
  }

  protected removeCoupon(): void {
    this.couponBusy.set(true);
    this.couponError.set(null);
    this.cart.removeCoupon().subscribe({
      next: () => this.couponBusy.set(false),
      error: () => this.couponBusy.set(false),
    });
  }

  // ── Checkout ─────────────────────────────────────────────────────────────

  protected goToCheckout(): void {
    if (this.cart.hasStockIssues()) {
      this.toasts.warning(
        'Disponibilità cambiata',
        'Sistema le quantità segnalate prima di procedere al pagamento.',
      );
      return;
    }
    void this.router.navigate(['/checkout']);
  }
}
