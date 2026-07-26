/**
 * Checkout in three steps: contatti → spedizione → pagamento.
 *
 * The page orchestrates, `CheckoutStore` decides. Everything that could charge a
 * customer twice lives in the store (idempotency keys, order state, polling);
 * here there is layout, the summary that never leaves the screen and the
 * takeover panels for the phases where the user must not press anything.
 */
import { ChangeDetectionStrategy, Component, afterNextRender, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthStore } from '../../../core/state/auth.store';
import { CartStore } from '../../../core/state/cart.store';
import { shippingMethodLabel } from '../../../core/utils/labels';
import { formatMoney } from '../../../core/utils/money';
import { UiButton } from '../../../shared/ui/button';
import { UiCheckbox } from '../../../shared/ui/checkbox';
import { UiEmptyState } from '../../../shared/ui/empty-state';
import { UiInput } from '../../../shared/ui/input';
import { UiSkeleton } from '../../../shared/ui/skeleton';
import { UiSpinner } from '../../../shared/ui/spinner';
import { UiTextarea } from '../../../shared/ui/textarea';
import { CheckoutStore } from '../checkout.store';
import { AddressForm } from '../components/address-form';
import { OrderSummary, summaryLineFromCartItem } from '../components/order-summary';
import { PaymentForm } from '../components/payment-form';
import { ShippingPicker } from '../components/shipping-picker';
import { CheckoutSteps } from '../components/steps';

@Component({
  selector: 'app-checkout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    UiButton,
    UiCheckbox,
    UiEmptyState,
    UiInput,
    UiSkeleton,
    UiSpinner,
    UiTextarea,
    AddressForm,
    CheckoutSteps,
    OrderSummary,
    PaymentForm,
    ShippingPicker,
  ],
  host: { class: 'block' },
  template: `
    <div class="container-page py-8 lg:py-12">
      <header class="flex flex-wrap items-baseline justify-between gap-3">
        <h1 class="text-2xl font-semibold tracking-tight text-strong sm:text-3xl">Checkout</h1>
        <a
          class="text-sm font-medium text-brand hover:text-brand-hover focus-ring"
          routerLink="/carrello"
        >
          Torna al carrello
        </a>
      </header>

      @if (cartLoading()) {
        <div class="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <ui-skeleton variant="rect" height="20rem" />
          <ui-skeleton variant="rect" height="24rem" />
        </div>
      } @else if (cart.isEmpty() && store.phase() === 'form') {
        <ui-empty-state
          class="mt-8"
          title="Non c’è nulla da pagare"
          description="Il carrello è vuoto: scegli qualcosa dal catalogo e torna qui."
        >
          <ui-button slot="action" size="lg" link="/catalogo">Vai al catalogo</ui-button>
        </ui-empty-state>
      } @else {
        <div class="mt-6 max-w-2xl">
          <app-checkout-steps
            [current]="store.step()"
            [reached]="store.reached()"
            (goTo)="store.goTo($event)"
          />
        </div>

        <div class="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div class="min-w-0">
            @switch (store.phase()) {
              @case ('form') {
                @switch (store.step()) {
                  @case ('contact') {
                    <section aria-labelledby="passo-contatti">
                      <h2 id="passo-contatti" class="text-lg font-semibold text-strong">
                        Come ti contattiamo
                      </h2>
                      <p class="mt-1 text-sm text-muted">
                        Ti scriviamo solo per la conferma d’ordine e la spedizione.
                      </p>

                      <div class="mt-5 grid gap-4" [formGroup]="store.contactForm">
                        <ui-input
                          label="Email"
                          type="email"
                          formControlName="email"
                          autocomplete="email"
                          inputmode="email"
                          required
                          [error]="emailError()"
                        />

                        <ui-textarea
                          label="Note per l’ordine (facoltativo)"
                          formControlName="customer_note"
                          [rows]="3"
                          [maxlength]="500"
                          placeholder="Istruzioni per il corriere, richieste sul confezionamento…"
                        />

                        @if (!auth.isAuthenticated()) {
                          <ui-checkbox
                            label="Crea un account con questa email"
                            hint="Ti servirà per seguire l’ordine e per i resi. Riceverai una email per impostare la password."
                            [checked]="createAccount()"
                            (checkedChange)="setCreateAccount($event)"
                          />
                          <p class="text-xs text-muted">
                            Hai già un account?
                            <a
                              class="font-medium text-brand hover:text-brand-hover focus-ring"
                              routerLink="/accedi"
                              [queryParams]="{ redirect: '/checkout' }"
                            >
                              Accedi
                            </a>
                            per usare i tuoi indirizzi salvati.
                          </p>
                        }
                      </div>

                      <div class="mt-6 flex justify-end">
                        <ui-button size="lg" (click)="store.next()">Continua</ui-button>
                      </div>
                    </section>
                  }

                  @case ('shipping') {
                    <section aria-labelledby="passo-spedizione">
                      <h2 id="passo-spedizione" class="text-lg font-semibold text-strong">
                        Dove spediamo
                      </h2>

                      <div class="mt-5">
                        <app-address-form
                          [form]="store.shippingAddress"
                          [savedAddresses]="store.savedAddresses()"
                          (savedAddressPicked)="store.useSavedAddress($event)"
                        />
                      </div>

                      <div class="mt-6 border-t border-subtle pt-5">
                        <ui-checkbox
                          label="L’indirizzo di fatturazione è lo stesso"
                          [checked]="store.billingSameAsShipping()"
                          (checkedChange)="store.setBillingSameAsShipping($event)"
                        />

                        @if (!store.billingSameAsShipping()) {
                          <div class="mt-4">
                            <h3 class="text-sm font-semibold text-strong">
                              Indirizzo di fatturazione
                            </h3>
                            <div class="mt-3">
                              <app-address-form [form]="store.billingAddress" />
                            </div>
                          </div>
                        }
                      </div>

                      <div class="mt-6 border-t border-subtle pt-5">
                        <app-shipping-picker
                          [options]="store.shippingOptions()"
                          [selected]="store.shippingMethod()"
                          [currency]="store.totals().currency"
                          [loading]="store.quoting()"
                          (changed)="store.setShippingMethod($event)"
                        />
                      </div>

                      <div class="mt-6 flex flex-wrap justify-between gap-3">
                        <ui-button variant="ghost" size="lg" (click)="store.back()">
                          Indietro
                        </ui-button>
                        <ui-button size="lg" (click)="store.next()">Continua al pagamento</ui-button>
                      </div>
                    </section>
                  }

                  @case ('payment') {
                    <section aria-labelledby="passo-pagamento">
                      <h2 id="passo-pagamento" class="text-lg font-semibold text-strong">
                        Pagamento
                      </h2>
                      <p class="mt-1 text-sm text-muted">
                        I dati della carta vanno al provider di pagamento: il negozio conserva solo
                        circuito e ultime quattro cifre.
                      </p>

                      <div class="mt-5">
                        <app-payment-form [form]="store.cardForm" />
                      </div>

                      <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
                        <ui-button variant="ghost" size="lg" (click)="store.back()">
                          Indietro
                        </ui-button>
                        <ui-button size="lg" [loading]="store.busy()" (click)="store.pay()">
                          Paga {{ total() }}
                        </ui-button>
                      </div>
                    </section>
                  }
                }
              }

              @case ('placing') {
                <div class="rounded-2xl border border-subtle bg-surface-raised p-8 text-center">
                  <ui-spinner size="lg" />
                  <p class="mt-3 font-medium text-strong">Stiamo registrando il tuo ordine…</p>
                  <p class="mt-1 text-sm text-muted">Non chiudere la pagina.</p>
                </div>
              }

              @case ('confirming') {
                <div class="rounded-2xl border border-subtle bg-surface-raised p-8 text-center">
                  <ui-spinner size="lg" />
                  <p class="mt-3 font-medium text-strong">Autorizzazione della carta in corso…</p>
                  <p class="mt-1 text-sm text-muted">Non chiudere la pagina.</p>
                </div>
              }

              @case ('polling') {
                <div class="rounded-2xl border border-subtle bg-surface-raised p-8 text-center">
                  <ui-spinner size="lg" />
                  <p class="mt-3 font-medium text-strong" aria-live="polite">
                    Stiamo confermando il pagamento…
                  </p>
                  <p class="mt-1 text-sm text-muted">
                    Attendiamo la conferma dell’incasso dal circuito
                    ({{ store.pollAttempt() }} di {{ store.pollMaxAttempts }}).
                  </p>
                </div>
              }

              @case ('three_ds') {
                <section
                  class="rounded-2xl border border-info/25 bg-surface-raised p-8"
                  aria-labelledby="verifica-3ds"
                >
                  <div class="mx-auto max-w-md text-center">
                    <span
                      class="mx-auto grid size-12 place-items-center rounded-full bg-info-subtle text-info"
                      aria-hidden="true"
                    >
                      <svg
                        class="size-6"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d="M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-3Z" />
                        <path d="m9 12 2 2 4-4" />
                      </svg>
                    </span>

                    <h2 id="verifica-3ds" class="mt-4 text-lg font-semibold text-strong">
                      Verifica con la tua banca
                    </h2>
                    <p class="mt-2 text-sm text-muted">
                      La carta richiede la conferma 3-D Secure. In un negozio reale ora si aprirebbe
                      la pagina della banca: qui la simuliamo, così puoi vedere come si comporta il
                      resto del flusso.
                    </p>
                    @if (store.nextAction(); as action) {
                      <p class="mt-2 font-mono text-xs break-all text-muted">{{ action.url }}</p>
                    }

                    <div class="mt-6 flex flex-wrap justify-center gap-2">
                      <ui-button size="lg" (click)="store.complete3ds()">
                        Confermo il pagamento
                      </ui-button>
                    </div>
                    <p class="mt-3 text-xs text-muted">
                      L’ordine è già registrato: qualunque cosa accada qui, non verrà duplicato.
                    </p>
                  </div>
                </section>
              }

              @case ('failed') {
                <section
                  class="rounded-2xl border border-danger/25 bg-surface-raised p-6"
                  aria-labelledby="pagamento-non-riuscito"
                  role="alert"
                >
                  <h2
                    id="pagamento-non-riuscito"
                    class="flex items-center gap-2 text-lg font-semibold text-danger"
                  >
                    <svg
                      class="size-5 shrink-0"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm.9 4v5.5H9.1V6h1.8Zm0 7v1.8H9.1V13h1.8Z"
                      />
                    </svg>
                    {{ failureTitle() }}
                  </h2>

                  @if (store.failure(); as failure) {
                    <p class="mt-2 text-sm text-default">{{ failure.message }}</p>
                    @if (failure.code) {
                      <p class="mt-1 font-mono text-xs text-muted">codice: {{ failure.code }}</p>
                    }
                  }

                  @if (store.stockIssue()) {
                    <div class="mt-4 rounded-xl border border-warning/30 bg-warning-subtle p-4">
                      <p class="text-sm font-medium text-warning">
                        {{ stockIssueLine() }}
                      </p>
                      <p class="mt-1 text-xs text-warning">
                        Nessun addebito è stato effettuato. Sistema la quantità nel carrello e
                        riprova.
                      </p>
                      <div class="mt-3">
                        <ui-button variant="secondary" link="/carrello">
                          Apri il carrello
                        </ui-button>
                      </div>
                    </div>
                  } @else {
                    <div class="mt-5 flex flex-wrap gap-2">
                      <ui-button size="lg" (click)="store.retryPayment()">
                        {{ retryLabel() }}
                      </ui-button>
                      <ui-button variant="ghost" size="lg" link="/catalogo">
                        Torna al catalogo
                      </ui-button>
                    </div>
                    <p class="mt-3 text-xs text-muted">
                      L’ordine è già registrato: riprovando non ne verrà creato un secondo.
                    </p>
                  }
                </section>
              }

              @case ('done') {
                <div class="rounded-2xl border border-subtle bg-surface-raised p-8 text-center">
                  <ui-spinner size="lg" />
                  <p class="mt-3 font-medium text-strong">Ordine registrato: ti portiamo alla conferma…</p>
                </div>
              }
            }
          </div>

          <aside class="lg:sticky lg:top-24">
            <app-order-summary
              [lines]="summaryLines()"
              [totals]="store.totals()"
              [couponCode]="cart.coupon()?.code ?? null"
              [shippingLabel]="shippingLabel()"
            >
              <a
                class="text-xs font-medium text-brand hover:text-brand-hover focus-ring"
                routerLink="/carrello"
              >
                Modifica il carrello
              </a>
            </app-order-summary>
          </aside>
        </div>
      }
    </div>
  `,
})
export class CheckoutPage {
  protected readonly store = inject(CheckoutStore);
  protected readonly cart = inject(CartStore);
  protected readonly auth = inject(AuthStore);

  protected readonly summaryLines = computed(() =>
    this.cart.items().map((item) => summaryLineFromCartItem(item)),
  );

  /**
   * A saved token with no cart yet means the first read is still on the way:
   * showing «non c'è nulla da pagare» in that gap would be a lie.
   */
  protected readonly cartLoading = computed(
    () => this.cart.cart() === null && this.cart.token() !== null,
  );

  protected readonly total = computed(() =>
    formatMoney(this.store.totals().total_cents, this.store.totals().currency),
  );

  protected readonly shippingLabel = computed(() =>
    shippingMethodLabel(this.store.shippingMethod()),
  );

  protected readonly createAccount = computed(() => {
    this.store.revision();
    return this.store.contactForm.controls.create_account.value;
  });

  protected readonly emailError = computed(() => {
    this.store.revision();
    const control = this.store.contactForm.controls.email;
    if (!control.touched || !control.errors) return null;
    if (control.errors['required']) return 'L’email è obbligatoria.';
    if (control.errors['email']) return 'Controlla l’indirizzo: manca qualcosa.';
    const server = control.errors['server'];
    return typeof server === 'string' ? server : 'Indirizzo non valido.';
  });

  protected readonly failureTitle = computed(() => {
    const failure = this.store.failure();
    if (this.store.stockIssue()) return 'Disponibilità insufficiente';
    if (!failure) return 'Pagamento non riuscito';
    if (failure.retriable) return 'Non siamo riusciti a completare l’operazione';
    return 'Pagamento non riuscito';
  });

  protected readonly retryLabel = computed(() =>
    this.store.failure()?.retriable ? 'Riprova' : 'Prova con un’altra carta',
  );

  /** Which article is short, and how many are left: the useful part of `OUT_OF_STOCK`. */
  protected readonly stockIssueLine = computed(() => {
    const issue = this.store.stockIssue();
    if (!issue) return '';
    const item = this.cart.items().find((line) => line.variant_id === issue.variant_id);
    const name = item ? `${item.product_name} — ${item.variant_name}` : 'Un articolo del carrello';
    const available = issue.available ?? 0;
    const requested = issue.requested ?? item?.qty ?? 0;
    if (available === 0) return `${name}: non è più disponibile.`;
    return `${name}: ne restano ${available}, ne hai richiesti ${requested}.`;
  });

  constructor() {
    afterNextRender(() => {
      this.store.start();
      // Availability and totals must be the current ones before anyone pays — but
      // only while no order exists: once it does the backend has marked the cart
      // `converted`, and re-reading it would only produce a 404.
      if (this.store.order() === null && this.cart.cart() !== null) {
        this.cart.refresh().subscribe({ error: () => undefined });
      }
    });
  }

  protected setCreateAccount(value: boolean): void {
    this.store.contactForm.controls.create_account.setValue(value);
  }
}
