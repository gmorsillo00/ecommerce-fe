/**
 * Thank-you page.
 *
 * The order arrives from three places, in this order of preference:
 * 1. `CheckoutStore.confirmedOrder()` — the checkout that just happened, which is
 *    the only source available to a **guest**: `GET /orders/{number}` is
 *    authenticated, so a guest cannot re-read their own order;
 * 2. `GET /orders/{number}` for a signed-in customer, so a reload or a bookmark
 *    still works;
 * 3. nothing readable — then the page says exactly that, showing the number and
 *    the way to get the details, instead of pretending the order is lost.
 */
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { OrdersApi } from '../../../core/api/orders.service';
import type { Address, CartTotals, OrderDetail } from '../../../core/api/models';
import { AuthStore } from '../../../core/state/auth.store';
import { formatDate } from '../../../core/utils/date';
import { orderStatusLabel, orderStatusTone, shippingMethodLabel } from '../../../core/utils/labels';
import { toApiError } from '../../../core/utils/api-error';
import { UiBadge } from '../../../shared/ui/badge';
import { UiButton } from '../../../shared/ui/button';
import { UiSkeleton } from '../../../shared/ui/skeleton';
import type { UiTone } from '../../../shared/ui/types';
import { CheckoutStore } from '../checkout.store';
import { OrderSummary, summaryLineFromOrderItem } from '../components/order-summary';

@Component({
  selector: 'app-order-confirmation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, UiBadge, UiButton, UiSkeleton, OrderSummary],
  host: { class: 'block' },
  template: `
    <div class="container-page py-10 lg:py-16">
      <div class="mx-auto max-w-3xl text-center">
        <span
          class="mx-auto grid size-14 place-items-center rounded-full bg-success-subtle text-success"
          aria-hidden="true"
        >
          <svg
            class="size-7"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="m5 12.5 4.5 4.5L19 7" />
          </svg>
        </span>

        <h1 class="mt-5 text-2xl font-semibold tracking-tight text-strong sm:text-3xl">
          Grazie, abbiamo ricevuto il tuo ordine
        </h1>
        <p class="mt-2 text-sm text-muted">
          Ti abbiamo inviato la conferma per email. Conserva questo numero: è il riferimento per
          qualunque richiesta.
        </p>

        <p class="mt-6 text-xs font-medium tracking-wide text-muted uppercase">Numero d’ordine</p>
        <p class="mt-1 font-mono text-2xl font-semibold tracking-tight text-strong tabular sm:text-3xl">
          {{ number() }}
        </p>

        <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
          @if (order()) {
            <ui-badge [tone]="statusTone()" dot>{{ statusLabel() }}</ui-badge>
            <span class="text-xs text-muted">Ordine del {{ placedAt() }}</span>
          }
        </div>

        @if (!verified()) {
          <p
            class="mx-auto mt-5 max-w-xl rounded-xl border border-info/25 bg-info-subtle px-4 py-3 text-sm text-info"
            role="status"
          >
            L’incasso è ancora in verifica presso il circuito di pagamento. L’ordine è registrato:
            appena arriva la conferma lo stato passa a «Pagato», senza che tu debba fare nulla.
          </p>
        }
      </div>

      @if (loading()) {
        <div class="mx-auto mt-10 grid max-w-4xl gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <ui-skeleton variant="rect" height="16rem" />
          <ui-skeleton variant="rect" height="20rem" />
        </div>
      } @else if (order(); as detail) {
        <div class="mx-auto mt-10 grid max-w-4xl items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div class="grid gap-6">
            <section
              class="rounded-2xl border border-subtle bg-surface-raised p-5"
              aria-labelledby="indirizzo-spedizione"
            >
              <h2 id="indirizzo-spedizione" class="text-base font-semibold text-strong">
                Spedizione
              </h2>
              <address class="mt-3 text-sm leading-relaxed text-default not-italic">
                <span class="block font-medium text-strong">
                  {{ detail.shipping_address.first_name }} {{ detail.shipping_address.last_name }}
                </span>
                @if (detail.shipping_address.company) {
                  <span class="block">{{ detail.shipping_address.company }}</span>
                }
                <span class="block">{{ detail.shipping_address.line1 }}</span>
                @if (detail.shipping_address.line2) {
                  <span class="block">{{ detail.shipping_address.line2 }}</span>
                }
                <span class="block">
                  {{ detail.shipping_address.postal_code }} {{ detail.shipping_address.city }}
                  ({{ detail.shipping_address.province }})
                </span>
                @if (detail.shipping_address.phone) {
                  <span class="block text-muted">{{ detail.shipping_address.phone }}</span>
                }
              </address>
              <p class="mt-3 border-t border-subtle pt-3 text-xs text-muted">
                {{ shippingLabel() }}
                @if (!sameBilling()) {
                  <span class="mt-1 block">
                    Fatturazione a {{ billingLine() }}
                  </span>
                }
              </p>
            </section>

            <section
              class="rounded-2xl border border-subtle bg-surface-raised p-5"
              aria-labelledby="prossimi-passi"
            >
              <h2 id="prossimi-passi" class="text-base font-semibold text-strong">Prossimi passi</h2>
              <ol class="mt-3 space-y-3 text-sm">
                <li class="flex gap-3">
                  <span
                    class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-subtle text-xs font-semibold text-brand"
                    aria-hidden="true"
                  >
                    1
                  </span>
                  <span>
                    <span class="block font-medium text-strong">Conferma del pagamento</span>
                    <span class="block text-muted">
                      Appena il circuito conferma l’incasso l’ordine passa a «Pagato».
                    </span>
                  </span>
                </li>
                <li class="flex gap-3">
                  <span
                    class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-subtle text-xs font-semibold text-brand"
                    aria-hidden="true"
                  >
                    2
                  </span>
                  <span>
                    <span class="block font-medium text-strong">Preparazione</span>
                    <span class="block text-muted">
                      Imballiamo tutto entro un giorno lavorativo.
                    </span>
                  </span>
                </li>
                <li class="flex gap-3">
                  <span
                    class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-subtle text-xs font-semibold text-brand"
                    aria-hidden="true"
                  >
                    3
                  </span>
                  <span>
                    <span class="block font-medium text-strong">Spedizione</span>
                    <span class="block text-muted">
                      Ti inviamo il numero di tracking per email appena il pacco parte.
                    </span>
                  </span>
                </li>
              </ol>
            </section>

            @if (!auth.isAuthenticated()) {
              <section
                class="rounded-2xl border border-brand/25 bg-brand-subtle p-5"
                aria-labelledby="crea-account"
              >
                <h2 id="crea-account" class="text-base font-semibold text-strong">
                  Crea un account con {{ detail.email }}
                </h2>
                <p class="mt-1.5 text-sm text-default">
                  Con un account segui la spedizione, ritrovi le fatture e non riscrivi più
                  l’indirizzo. Gli ordini fatti come ospite con questa email finiranno lì dentro.
                </p>
                <div class="mt-4 flex flex-wrap gap-2">
                  <ui-button link="/registrati">Crea l’account</ui-button>
                  <ui-button variant="secondary" link="/accedi">Ho già un account</ui-button>
                </div>
              </section>
            }

            <div class="flex flex-wrap gap-2">
              @if (auth.isAuthenticated()) {
                <ui-button variant="secondary" [link]="['/account/ordini', number()]">
                  Dettaglio dell’ordine
                </ui-button>
                <ui-button variant="ghost" link="/account/ordini">I miei ordini</ui-button>
              }
              <ui-button variant="ghost" link="/catalogo">Continua lo shopping</ui-button>
            </div>
          </div>

          <aside>
            <app-order-summary
              heading="Cosa hai ordinato"
              [lines]="lines()"
              [totals]="totals()"
              [couponCode]="detail.coupon_code"
              [shippingLabel]="shippingLabel()"
            />
          </aside>
        </div>
      } @else {
        <div class="mx-auto mt-10 max-w-xl rounded-2xl border border-subtle bg-surface-raised p-6 text-center">
          <p class="text-sm text-default">
            {{ unreadableMessage() }}
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-2">
            @if (!auth.isAuthenticated()) {
              <!-- Navigazione programmatica: il pulsante del design system non porta
                   ancora i query parameter, e il ritorno a questa pagina è il punto. -->
              <ui-button (click)="goToLogin()">Accedi per vedere l’ordine</ui-button>
            }
            <ui-button variant="secondary" link="/catalogo">Torna al catalogo</ui-button>
          </div>
        </div>
      }

      <p class="mt-10 text-center text-xs text-muted">
        Qualcosa non torna? Scrivici e cita il numero
        <span class="font-mono">{{ number() }}</span
        >:
        <a class="font-medium text-brand hover:text-brand-hover focus-ring" routerLink="/">
          siamo qui
        </a>
        .
      </p>
    </div>
  `,
})
export class OrderConfirmationPage {
  /** Route parameter, delivered by `withComponentInputBinding()`. */
  readonly number = input.required<string>();

  private readonly ordersApi = inject(OrdersApi);
  private readonly checkout = inject(CheckoutStore);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthStore);

  private readonly fetched = signal<OrderDetail | null>(null);
  protected readonly loading = signal(false);
  private readonly unreadable = signal<string | null>(null);
  /** Plain field on purpose: it guards the fetch without re-triggering the effect. */
  private requestedFor: string | null = null;

  /**
   * Freshly read order first (a signed-in customer reloading sees the current
   * status), then the one just placed — which is all a guest will ever have.
   */
  protected readonly order = computed<OrderDetail | null>(() => {
    const orderNumber = this.number();
    const fetched = this.fetched();
    if (fetched && fetched.number === orderNumber) return fetched;
    const confirmed = this.checkout.confirmedOrder();
    if (confirmed && confirmed.number === orderNumber) return confirmed;
    return null;
  });

  protected readonly lines = computed(
    () => this.order()?.items.map((item) => summaryLineFromOrderItem(item)) ?? [],
  );

  /** Order totals reshaped as `CartTotals`, the only shape the summary knows. */
  protected readonly totals = computed<CartTotals>(() => {
    const detail = this.order();
    if (!detail) {
      return {
        subtotal_cents: 0,
        discount_cents: 0,
        shipping_cents: 0,
        tax_cents: 0,
        total_cents: 0,
        currency: 'EUR',
        free_shipping_missing_cents: 0,
      };
    }
    return {
      subtotal_cents: detail.subtotal_cents,
      discount_cents: detail.discount_cents,
      shipping_cents: detail.shipping_cents,
      tax_cents: detail.tax_cents,
      total_cents: detail.total_cents,
      currency: detail.currency,
      free_shipping_missing_cents: 0,
    };
  });

  protected readonly statusLabel = computed(() => orderStatusLabel(this.order()?.status ?? ''));

  protected readonly statusTone = computed<UiTone>(() => {
    const detail = this.order();
    if (!detail) return 'neutral';
    return orderStatusTone(detail.status) as UiTone;
  });

  protected readonly placedAt = computed(() => formatDate(this.order()?.placed_at));

  protected readonly shippingLabel = computed(() =>
    shippingMethodLabel(this.order()?.shipping_method ?? 'standard'),
  );

  /**
   * `true` when the receipt is settled. A guest cannot poll the order, so the
   * banner stays visible until the status itself says otherwise.
   */
  protected readonly verified = computed(() => {
    const detail = this.order();
    if (!detail) return true;
    if (detail.status === 'pending_payment' || detail.status === 'payment_failed') return false;
    return true;
  });

  protected readonly sameBilling = computed(() => {
    const detail = this.order();
    if (!detail) return true;
    return this.addressKey(detail.shipping_address) === this.addressKey(detail.billing_address);
  });

  protected readonly billingLine = computed(() => {
    const address = this.order()?.billing_address;
    if (!address) return '';
    return `${address.first_name} ${address.last_name}, ${address.line1}, ${address.postal_code} ${address.city} (${address.province})`;
  });

  protected readonly unreadableMessage = computed(
    () =>
      this.unreadable() ??
      'Non possiamo mostrare i dettagli di questo ordine da qui: accedi con l’email usata al momento dell’acquisto.',
  );

  constructor() {
    // A signed-in customer always gets the authoritative status, whether they just
    // paid or came back to the link later. Guarded by a plain field so a failed
    // read cannot turn this effect into a request loop.
    effect(() => {
      const orderNumber = this.number();
      if (!this.auth.isAuthenticated() || this.requestedFor === orderNumber) return;
      this.requestedFor = orderNumber;
      this.load(orderNumber);
    });

    // A guest who reloads the page has no way to read the order: say so plainly.
    afterNextRender(() => {
      if (!this.order() && !this.auth.isAuthenticated()) {
        this.unreadable.set(
          'Questo ordine è stato fatto come ospite: i dettagli sono nell’email di conferma. Accedi con la stessa email per ritrovarlo qui.',
        );
      }
    });
  }

  /** Sign in and come straight back here. */
  protected goToLogin(): void {
    void this.router.navigate(['/accedi'], {
      queryParams: { redirect: `/ordine-confermato/${this.number()}` },
    });
  }

  private load(orderNumber: string): void {
    // No spinner when the order just placed is already on screen: replacing it with
    // a skeleton would look like something went wrong.
    if (!this.order()) this.loading.set(true);

    this.ordersApi.get(orderNumber).subscribe({
      next: (detail) => {
        this.fetched.set(detail);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        const info = toApiError(error);
        this.loading.set(false);
        this.unreadable.set(
          info.status === 404
            ? 'Non troviamo questo ordine sul tuo account. Se l’hai fatto come ospite, i dettagli sono nell’email di conferma.'
            : info.message,
        );
      },
    });
  }

  /** Structural comparison: two addresses are «the same» if every field matches. */
  private addressKey(address: Address): string {
    return [
      address.first_name,
      address.last_name,
      address.company ?? '',
      address.line1,
      address.line2 ?? '',
      address.postal_code,
      address.city,
      address.province,
      address.country_code,
    ]
      .join('|')
      .toLowerCase();
  }
}
