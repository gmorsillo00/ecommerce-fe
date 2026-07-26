/**
 * Checkout state: the three steps, the shipping quote, the order and the payment.
 *
 * Four decisions worth explaining, because they are the ones that stop the shop
 * from charging a customer twice or losing a paid order:
 *
 * 1. **The forms live here, not in the page.** Going back from «pagamento» to
 *    «contatti» must not wipe what was typed. `@if` destroys the child
 *    components, so the `FormGroup`s cannot live inside them: they are created
 *    once here and handed to the presentational components as inputs.
 * 2. **`Idempotency-Key` is derived from the request body.** The same body (the
 *    user hitting «Paga» again after the connection dropped) reuses the key, so
 *    the backend replays the stored response instead of creating a second order.
 *    A *different* body — a different card after a decline — mints a new key,
 *    because with the old one the backend would faithfully replay the refusal.
 * 3. **The order becomes `paid` through the webhook, never through the redirect.**
 *    After `confirm` we poll `GET /orders/{number}` (10 attempts, 500 ms). A
 *    guest cannot read that endpoint (it is authenticated): the first 401 stops
 *    the loop and the confirmation page says plainly that the receipt is still
 *    being verified, instead of pretending to know.
 * 4. **The cart is forgotten only once the order exists.** The backend marks it
 *    `converted`, so keeping the local token would only produce a 404 later.
 */
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  Observable,
  Subscription,
  catchError,
  concatMap,
  debounceTime,
  first,
  map,
  merge,
  of,
  take,
  tap,
  timer,
} from 'rxjs';

import { CheckoutApi } from '../../core/api/checkout.service';
import { OrdersApi } from '../../core/api/orders.service';
import { ProfileApi } from '../../core/api/profile.service';
import type {
  Address,
  CartTotals,
  CheckoutInput,
  CheckoutQuoteInput,
  CheckoutQuoteResponse,
  ConfirmPaymentResponse,
  OrderDetail,
  OrderStatus,
  OutOfStockDetails,
  PaymentIntent,
  PaymentNextAction,
  ShippingMethod,
  ShippingOption,
} from '../../core/api/models';
import { AuthStore } from '../../core/state/auth.store';
import { CartStore } from '../../core/state/cart.store';
import { ToastStore } from '../../core/state/toast.store';
import { fieldErrors, toApiError } from '../../core/utils/api-error';
import { newIdempotencyKey } from '../../core/utils/idempotency';
import {
  createAddressForm,
  createCardForm,
  patchAddressForm,
  toAddressInput,
  toConfirmPaymentInput,
} from './components/form-support';

/** Contract § 5: the frontend polls the order, max 10 attempts every 500 ms. */
export const POLL_INTERVAL_MS = 500;
export const POLL_MAX_ATTEMPTS = 10;

export type CheckoutStep = 'contact' | 'shipping' | 'payment';

export const CHECKOUT_STEPS = ['contact', 'shipping', 'payment'] as const satisfies readonly CheckoutStep[];

export const CHECKOUT_STEP_LABELS: Record<CheckoutStep, string> = {
  contact: 'Contatti',
  shipping: 'Spedizione',
  payment: 'Pagamento',
};

/**
 * Where the flow is. Everything that is not `form` (or `failed`) takes over the
 * screen: while an order is being created the user must not be able to submit again.
 */
export type CheckoutPhase =
  | 'form'
  | 'placing'
  | 'confirming'
  | 'three_ds'
  | 'polling'
  | 'failed'
  | 'done';

export interface PaymentFailure {
  code: string | null;
  message: string;
  /** `true` for a transport failure: retrying reuses the same idempotency key. */
  retriable: boolean;
}

/** Statuses that still wait for the webhook: polling must not stop on these. */
const PENDING_STATUSES: ReadonlySet<string> = new Set<OrderStatus>([
  'pending_payment',
  'payment_failed',
]);

type PollResult =
  | { readonly kind: 'order'; readonly order: OrderDetail }
  | { readonly kind: 'unreadable' }
  | { readonly kind: 'timeout' };

@Injectable({ providedIn: 'root' })
export class CheckoutStore {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CheckoutApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly profileApi = inject(ProfileApi);
  private readonly cart = inject(CartStore);
  private readonly auth = inject(AuthStore);
  private readonly toasts = inject(ToastStore);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  // ── Forms ────────────────────────────────────────────────────────────────

  /**
   * `updateOn: 'blur'` on the email: an address is invalid for most of the time
   * it takes to type it, and flagging it at every keystroke teaches the user to
   * ignore the red text.
   */
  readonly contactForm = this.fb.group({
    email: this.fb.control('', {
      validators: [Validators.required, Validators.email],
      updateOn: 'blur',
    }),
    customer_note: this.fb.control(''),
    create_account: this.fb.control(false),
  });

  readonly shippingAddress = createAddressForm(this.fb);
  readonly billingAddress = createAddressForm(this.fb);
  readonly cardForm = createCardForm(this.fb);

  // ── State ────────────────────────────────────────────────────────────────

  private readonly _step = signal<CheckoutStep>('contact');
  private readonly _reached = signal<readonly CheckoutStep[]>(['contact']);
  private readonly _phase = signal<CheckoutPhase>('form');
  private readonly _billingSameAsShipping = signal(true);
  private readonly _shippingMethod = signal<ShippingMethod>('standard');
  private readonly _quote = signal<CheckoutQuoteResponse | null>(null);
  private readonly _quoting = signal(false);
  private readonly _savedAddresses = signal<readonly Address[]>([]);
  private readonly _order = signal<OrderDetail | null>(null);
  private readonly _payment = signal<PaymentIntent | null>(null);
  private readonly _nextAction = signal<PaymentNextAction | null>(null);
  private readonly _failure = signal<PaymentFailure | null>(null);
  private readonly _stockIssue = signal<OutOfStockDetails | null>(null);
  private readonly _pollAttempt = signal(0);
  private readonly _confirmedOrder = signal<OrderDetail | null>(null);
  private readonly _paymentVerified = signal(false);

  /** Bumped by any form event: it is what redraws validity in a zoneless app. */
  private readonly _revision = signal(0);

  /** Idempotency keys, one per operation, fingerprinted on the request body. */
  private readonly keys = new Map<string, { fingerprint: string; key: string }>();

  /** Body of the last quote actually requested: stops identical round trips. */
  private lastQuoted: string | null = null;
  private polling: Subscription | null = null;

  constructor() {
    merge(
      this.contactForm.events,
      this.shippingAddress.events,
      this.billingAddress.events,
      this.cardForm.events,
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => this._revision.update((n) => n + 1));

    // The quote follows the address: as soon as it is complete the totals and the
    // shipping options appear, without the customer having to ask for them.
    this.shippingAddress.valueChanges
      .pipe(debounceTime(400), takeUntilDestroyed())
      .subscribe(() => this.loadQuote());
  }

  // ── Reads ────────────────────────────────────────────────────────────────

  readonly step = this._step.asReadonly();
  readonly reached = this._reached.asReadonly();
  readonly phase = this._phase.asReadonly();
  readonly billingSameAsShipping = this._billingSameAsShipping.asReadonly();
  readonly shippingMethod = this._shippingMethod.asReadonly();
  readonly quote = this._quote.asReadonly();
  readonly quoting = this._quoting.asReadonly();
  readonly savedAddresses = this._savedAddresses.asReadonly();
  readonly order = this._order.asReadonly();
  readonly nextAction = this._nextAction.asReadonly();
  readonly failure = this._failure.asReadonly();
  readonly stockIssue = this._stockIssue.asReadonly();
  readonly pollAttempt = this._pollAttempt.asReadonly();
  readonly pollMaxAttempts = POLL_MAX_ATTEMPTS;
  /** Order of the last completed checkout: the confirmation page reads it from here. */
  readonly confirmedOrder = this._confirmedOrder.asReadonly();
  /** `false` when the receipt could not be confirmed (guest, or webhook still late). */
  readonly paymentVerified = this._paymentVerified.asReadonly();
  readonly revision = this._revision.asReadonly();

  /** Shipping options from the quote; empty until the address is known. */
  readonly shippingOptions = computed<readonly ShippingOption[]>(
    () => this._quote()?.shipping_options ?? [],
  );

  /** Quote totals when available, cart totals meanwhile: the summary is never blank. */
  readonly totals = computed<CartTotals>(() => this._quote()?.totals ?? this.cart.totals());

  readonly busy = computed(() => {
    const phase = this._phase();
    return phase === 'placing' || phase === 'confirming' || phase === 'polling';
  });

  readonly contactValid = computed(() => {
    this._revision();
    return this.contactForm.valid;
  });

  readonly shippingValid = computed(() => {
    this._revision();
    if (this.shippingAddress.invalid) return false;
    return this._billingSameAsShipping() || this.billingAddress.valid;
  });

  readonly cardValid = computed(() => {
    this._revision();
    return this.cardForm.valid;
  });

  /** A step is reachable once it has been reached, or as soon as it is unlocked. */
  readonly canReach = computed(() => {
    const reached = this._reached();
    const contact = this.contactValid();
    const shipping = this.shippingValid();
    return (step: CheckoutStep): boolean => {
      if (reached.includes(step)) return true;
      if (step === 'shipping') return contact;
      if (step === 'payment') return contact && shipping;
      return true;
    };
  });

  // ── Lifecycle ────────────────────────────────────────────────────────────

  /**
   * Called by the page when it is shown. Prefills what is known, loads the saved
   * addresses and starts a clean attempt if the previous one already went through.
   */
  start(): void {
    if (this._phase() === 'done') {
      this.reset();
    } else if (this._phase() === 'failed') {
      // Back on the page after a refusal: show the form again, but keep the order
      // and the payment intent — retrying must never create a second order.
      this._failure.set(null);
      this._stockIssue.set(null);
      this._phase.set('form');
      if (this._order() !== null) this.goTo('payment');
    }

    const user = this.auth.user();
    if (user && !this.contactForm.controls.email.value) {
      this.contactForm.controls.email.setValue(user.email);
      const [firstName, ...rest] = user.full_name.trim().split(/\s+/);
      if (firstName && !this.shippingAddress.controls.first_name.value) {
        this.shippingAddress.controls.first_name.setValue(firstName);
        if (rest.length > 0) this.shippingAddress.controls.last_name.setValue(rest.join(' '));
      }
    }

    if (this.auth.isAuthenticated() && this._savedAddresses().length === 0) {
      this.profileApi
        .listAddresses()
        .pipe(catchError(() => of({ items: [] as Address[] })))
        .subscribe((response) => {
          this._savedAddresses.set(response.items);
          const preferred =
            response.items.find((address) => address.is_default_shipping) ?? response.items[0];
          if (preferred && this.shippingAddress.pristine) this.useSavedAddress(preferred);
        });
    }
  }

  /** Clears the attempt in progress. The confirmed order is deliberately kept. */
  reset(): void {
    this.polling?.unsubscribe();
    this.polling = null;
    this.keys.clear();
    this.lastQuoted = null;
    this._step.set('contact');
    this._reached.set(['contact']);
    this._phase.set('form');
    this._quote.set(null);
    this._order.set(null);
    this._payment.set(null);
    this._nextAction.set(null);
    this._failure.set(null);
    this._stockIssue.set(null);
    this._pollAttempt.set(0);
    this.cardForm.reset();
    this.cardForm.markAsUntouched();
  }

  // ── Navigation between steps ─────────────────────────────────────────────

  goTo(step: CheckoutStep): void {
    if (!this.canReach()(step)) return;
    this._step.set(step);
    this._reached.update((reached) => (reached.includes(step) ? reached : [...reached, step]));
    if (step === 'shipping') this.loadQuote();
  }

  next(): void {
    const step = this._step();
    if (step === 'contact') {
      if (!this.contactValid()) {
        this.contactForm.markAllAsTouched();
        return;
      }
      this.goTo('shipping');
      return;
    }
    if (step === 'shipping') {
      if (!this.shippingValid()) {
        this.shippingAddress.markAllAsTouched();
        if (!this._billingSameAsShipping()) this.billingAddress.markAllAsTouched();
        return;
      }
      this.goTo('payment');
    }
  }

  back(): void {
    const index = CHECKOUT_STEPS.indexOf(this._step());
    if (index > 0) this._step.set(CHECKOUT_STEPS[index - 1]);
  }

  // ── Addresses and shipping ───────────────────────────────────────────────

  setBillingSameAsShipping(same: boolean): void {
    this._billingSameAsShipping.set(same);
  }

  useSavedAddress(address: Address): void {
    patchAddressForm(this.shippingAddress, address);
    this.loadQuote();
  }

  setShippingMethod(method: ShippingMethod): void {
    if (method === this._shippingMethod()) return;
    this._shippingMethod.set(method);
    this.loadQuote();
  }

  /**
   * Totals and shipping options for the address typed so far. Read-only on the
   * backend: no stock reservation, no order. Silent when the address is still
   * incomplete — quoting a half-typed address would only produce a 422.
   */
  loadQuote(): void {
    if (this.shippingAddress.invalid || this.cart.isEmpty()) return;

    const body: CheckoutQuoteInput = {
      shipping_address: toAddressInput(this.shippingAddress),
      shipping_method: this._shippingMethod(),
    };
    const fingerprint = JSON.stringify(body);
    if (fingerprint === this.lastQuoted) return;
    this.lastQuoted = fingerprint;

    this._quoting.set(true);
    this.api.quote(body).subscribe({
      next: (response) => {
        this._quote.set(response);
        this._quoting.set(false);
      },
      error: () => {
        // Forget the fingerprint: the next attempt must be allowed to go out.
        this.lastQuoted = null;
        this._quoting.set(false);
      },
    });
  }

  // ── Payment ──────────────────────────────────────────────────────────────

  /**
   * Single entry point of the payment: creates the order if it does not exist yet
   * and confirms it. Retrying after a decline reuses the same order and the same
   * payment intent — the customer does not refill anything.
   */
  pay(): void {
    if (this.busy()) return;
    if (!this.cardValid()) {
      this.cardForm.markAllAsTouched();
      return;
    }

    this._failure.set(null);
    this._stockIssue.set(null);

    const existing = this._order();
    if (existing) {
      this.confirmPayment(existing.number);
      return;
    }
    this.placeOrder();
  }

  /**
   * Back to the card form after a refusal. Order and payment intent are kept, so
   * the second attempt confirms the same intent instead of creating a new order.
   *
   * A **transport** failure leaves the card untouched on purpose: the body stays
   * identical, therefore the idempotency key stays identical, therefore the retry
   * either replays the stored response or completes the operation that was lost —
   * it can never charge twice. A **refused** card is cleared, because with the old
   * key the backend would faithfully replay the refusal.
   */
  retryPayment(): void {
    const failure = this._failure();
    this._failure.set(null);
    this._phase.set('form');
    if (failure?.retriable) return;

    this.cardForm.controls.number.reset();
    this.cardForm.controls.cvc.reset();
    this.cardForm.controls.number.markAsUntouched();
    this.cardForm.controls.cvc.markAsUntouched();
  }

  /** Mock 3-D Secure: the customer confirms and we go back to waiting for the webhook. */
  complete3ds(): void {
    const order = this._order();
    if (!order) return;
    this._nextAction.set(null);
    this.startPolling(order.number);
  }

  private placeOrder(): void {
    const body: CheckoutInput = {
      email: this.contactForm.controls.email.value.trim(),
      shipping_address: toAddressInput(this.shippingAddress),
      billing_address: this._billingSameAsShipping()
        ? null
        : toAddressInput(this.billingAddress),
      shipping_method: this._shippingMethod(),
      customer_note: this.contactForm.controls.customer_note.value.trim() || null,
      create_account: this.contactForm.controls.create_account.value,
    };

    this._phase.set('placing');
    this.api.createOrder(body, this.idempotencyKey('order', body)).subscribe({
      next: (response) => {
        this._order.set(response.order);
        this._payment.set(response.payment);
        this.confirmPayment(response.order.number);
      },
      error: (error: unknown) => this.onOrderError(error),
    });
  }

  private confirmPayment(orderNumber: string): void {
    const payment = this._payment();
    if (!payment) {
      this.onOrderError(new Error('Nessun pagamento da confermare.'));
      return;
    }

    const body = toConfirmPaymentInput(this.cardForm);
    const key = this.idempotencyKey('confirm', { payment_id: payment.payment_id, ...body });

    this._phase.set('confirming');
    this.api.confirmPayment(payment.payment_id, body, key).subscribe({
      next: (response) => this.onConfirmed(orderNumber, response),
      error: (error: unknown) => this.onConfirmError(error),
    });
  }

  private onConfirmed(orderNumber: string, response: ConfirmPaymentResponse): void {
    if (response.status === 'requires_action') {
      this._nextAction.set(response.next_action);
      this._phase.set('three_ds');
      return;
    }
    if (response.status === 'failed') {
      this._failure.set({
        code: response.failure_code,
        message: response.failure_message ?? 'Pagamento rifiutato.',
        retriable: false,
      });
      this._phase.set('failed');
      return;
    }
    // `succeeded` / `processing`: the truth is the webhook, so we go and look.
    this.startPolling(orderNumber);
  }

  private onOrderError(error: unknown): void {
    const info = toApiError(error);

    if (info.code === 'OUT_OF_STOCK') {
      this._stockIssue.set((info.details ?? {}) as OutOfStockDetails);
      this._failure.set({ code: info.code, message: info.message, retriable: false });
      this._phase.set('failed');
      // Fresh availability, so the cart shows the real numbers when the user goes back.
      this.cart.refresh().subscribe({ error: () => undefined });
      return;
    }

    if (info.code === 'CART_EMPTY') {
      this._phase.set('form');
      this.toasts.warning('Il carrello è vuoto', 'Aggiungi qualcosa prima di pagare.');
      this.cart.clear();
      return;
    }

    if (info.code === 'VALIDATION_ERROR') {
      this.applyServerFieldErrors(error);
      this._phase.set('form');
      return;
    }

    this._failure.set({
      code: info.code,
      message: info.message,
      retriable: info.status === 0 || info.status >= 500,
    });
    this._phase.set('failed');
  }

  private onConfirmError(error: unknown): void {
    const info = toApiError(error);
    const details = (info.details ?? {}) as {
      failure_code?: string | null;
      failure_message?: string | null;
    };

    this._failure.set({
      code: details.failure_code ?? info.code,
      message: details.failure_message ?? info.message,
      // A transport failure keeps the same key: retrying replays, it never charges twice.
      retriable: info.status === 0 || info.status >= 500,
    });
    this._phase.set('failed');
  }

  /**
   * Waits for the webhook. Stops at the first useful answer: an order that left
   * the pending statuses, or a response we are not allowed to read (guest).
   */
  private startPolling(orderNumber: string): void {
    this._phase.set('polling');
    this._pollAttempt.set(0);
    this.polling?.unsubscribe();

    if (!this.isBrowser) {
      this.finish(orderNumber, null);
      return;
    }

    this.polling = timer(0, POLL_INTERVAL_MS)
      .pipe(
        take(POLL_MAX_ATTEMPTS),
        tap((index) => this._pollAttempt.set(index + 1)),
        concatMap(() => this.readOrder(orderNumber)),
        first(
          (result) => result.kind !== 'timeout',
          { kind: 'timeout' } as PollResult,
        ),
      )
      .subscribe((result) => {
        this.finish(orderNumber, result.kind === 'order' ? result.order : null);
      });
  }

  private readOrder(orderNumber: string): Observable<PollResult> {
    return this.ordersApi.get(orderNumber).pipe(
      map<OrderDetail, PollResult>((order) =>
        PENDING_STATUSES.has(order.status) ? { kind: 'timeout' } : { kind: 'order', order },
      ),
      // 401 for a guest, 404 for an order that is not theirs: no point retrying.
      catchError(() => of<PollResult>({ kind: 'unreadable' })),
    );
  }

  private finish(orderNumber: string, order: OrderDetail | null): void {
    const confirmed = order ?? this._order();
    this._confirmedOrder.set(confirmed);
    this._paymentVerified.set(order !== null && !PENDING_STATUSES.has(order.status));
    this._phase.set('done');
    // The backend marked the cart `converted`: keeping the token would only 404.
    this.cart.clear();
    void this.router.navigate(['/ordine-confermato', orderNumber]);
  }

  // ── Internals ────────────────────────────────────────────────────────────

  /**
   * One key per operation, tied to the body that produced it. Same body → same
   * key (a retry replays the stored response); changed body → new key, because
   * the backend would otherwise replay an answer that no longer applies.
   */
  private idempotencyKey(slot: string, body: unknown): string {
    const fingerprint = JSON.stringify(body);
    const cached = this.keys.get(slot);
    if (cached && cached.fingerprint === fingerprint) return cached.key;
    const entry = { fingerprint, key: newIdempotencyKey() };
    this.keys.set(slot, entry);
    return entry.key;
  }

  /** `details.fields` uses dotted paths (`shipping_address.province`): map them back. */
  private applyServerFieldErrors(error: unknown): void {
    const fields = fieldErrors(error);
    let jumped = false;

    for (const [path, message] of Object.entries(fields)) {
      const [head, tail] = path.split('.');
      const group =
        head === 'shipping_address'
          ? this.shippingAddress
          : head === 'billing_address'
            ? this.billingAddress
            : null;

      if (group && tail) {
        const control = group.get(tail);
        if (control) {
          control.setErrors({ ...(control.errors ?? {}), server: message });
          control.markAsTouched();
          if (!jumped) {
            this.goTo('shipping');
            jumped = true;
          }
        }
        continue;
      }

      if (head === 'email') {
        const control = this.contactForm.controls.email;
        control.setErrors({ ...(control.errors ?? {}), server: message });
        control.markAsTouched();
        if (!jumped) {
          this._step.set('contact');
          jumped = true;
        }
      }
    }

    if (!jumped) {
      this.toasts.error('Dati non validi', toApiError(error).message);
    }
  }
}
