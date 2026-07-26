/**
 * Card fields.
 *
 * Nothing here touches the network: the card is validated on the client (Luhn,
 * expiry, CVC length) only to stop the obvious typo before it becomes a refused
 * payment on the customer's statement. The refusal that matters still comes from
 * the provider.
 *
 * The test cards are printed in clear text on purpose: this is a demonstration
 * environment and a customer must be able to try success, refusal and 3-D Secure
 * without going and looking for the numbers somewhere else.
 */
import { ChangeDetectionStrategy, Component, effect, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';

import { UiInput } from '../../../shared/ui/input';
import {
  type CardFormControls,
  type CardFormGroup,
  TEST_CARDS,
  type TestCard,
  controlError,
  formRevision,
  maskCardNumber,
  maskExpiry,
  onlyDigits,
} from './form-support';

const MESSAGES: Readonly<Record<keyof CardFormControls, Record<string, string>>> = {
  holder_name: {
    required: 'Il nome sulla carta è obbligatorio.',
    maxlength: 'Massimo 120 caratteri.',
  },
  number: {
    required: 'Il numero della carta è obbligatorio.',
    cardLength: 'Il numero della carta ha da 13 a 19 cifre.',
    luhn: 'Il numero non supera il controllo di validità: ricontrolla le cifre.',
  },
  expiry: {
    required: 'La scadenza è obbligatoria.',
    expiryFormat: 'Usa il formato MM/AA.',
    expiryMonth: 'Il mese va da 01 a 12.',
    expired: 'La carta risulta scaduta.',
  },
  cvc: {
    required: 'Il CVC è obbligatorio.',
    cvc: 'Il CVC ha 3 cifre (4 su American Express).',
  },
};

const TONE_CLASSES: Record<TestCard['tone'], string> = {
  success: 'text-success',
  danger: 'text-danger',
  info: 'text-info',
};

@Component({
  selector: 'app-payment-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, UiInput],
  host: { class: 'block' },
  template: `
    <div class="grid gap-4 sm:grid-cols-2" [formGroup]="form()">
      <ui-input
        class="sm:col-span-2"
        label="Nome sulla carta"
        formControlName="holder_name"
        autocomplete="cc-name"
        required
        [error]="error('holder_name')"
      />

      <ui-input
        class="sm:col-span-2"
        label="Numero della carta"
        formControlName="number"
        autocomplete="cc-number"
        inputmode="numeric"
        placeholder="4242 4242 4242 4242"
        [maxlength]="23"
        required
        [error]="error('number')"
      />

      <ui-input
        label="Scadenza"
        formControlName="expiry"
        autocomplete="cc-exp"
        inputmode="numeric"
        placeholder="MM/AA"
        [maxlength]="5"
        required
        [error]="error('expiry')"
      />

      <ui-input
        label="CVC"
        formControlName="cvc"
        autocomplete="cc-csc"
        inputmode="numeric"
        placeholder="123"
        [maxlength]="4"
        required
        hint="Le 3 cifre sul retro"
        [error]="error('cvc')"
      />
    </div>

    <section
      class="mt-6 rounded-xl border border-info/25 bg-info-subtle p-4"
      aria-labelledby="carte-di-prova"
    >
      <h3 id="carte-di-prova" class="flex items-center gap-2 text-sm font-semibold text-info">
        <svg
          class="size-4 shrink-0"
          viewBox="0 0 16 16"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm.75 5.75v4.5h-1.5v-4.5h1.5Zm0-2.5v1.5h-1.5v-1.5h1.5Z"
          />
        </svg>
        Ambiente dimostrativo: usa una carta di prova
      </h3>
      <p class="mt-1 text-xs text-info">
        Nessun addebito reale. Scadenza e CVC sono liberi (per esempio 12/30 e 123).
      </p>

      <ul class="mt-3 space-y-2">
        @for (card of testCards; track card.number) {
          <li class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <button
              type="button"
              class="rounded-md border border-info/30 bg-surface-raised px-2 py-1 font-mono text-xs font-medium text-strong tabular transition-colors duration-150 hover:bg-surface-sunken focus-ring motion-reduce:transition-none"
              [attr.aria-label]="'Usa la carta ' + card.label"
              (click)="useTestCard(card)"
            >
              {{ card.number }}
            </button>
            <span class="text-xs font-medium" [class]="tone(card)">{{ card.label }}</span>
            <span class="w-full text-xs text-muted sm:w-auto">{{ card.outcome }}</span>
          </li>
        }
      </ul>
    </section>
  `,
})
export class PaymentForm {
  readonly form = input.required<CardFormGroup>();

  protected readonly testCards = TEST_CARDS;

  private readonly revision = formRevision(this.form);

  constructor() {
    // Masks: `emitEvent: false` keeps validation running without looping back here.
    effect((onCleanup) => {
      const group = this.form();
      const number = group.controls.number;
      const expiry = group.controls.expiry;
      const cvc = group.controls.cvc;

      const subscriptions = [
        number.valueChanges.subscribe((raw) => {
          const masked = maskCardNumber(raw);
          if (masked !== raw) number.setValue(masked, { emitEvent: false });
        }),
        expiry.valueChanges.subscribe((raw) => {
          const masked = maskExpiry(raw);
          if (masked !== raw) expiry.setValue(masked, { emitEvent: false });
        }),
        cvc.valueChanges.subscribe((raw) => {
          const digits = onlyDigits(raw).slice(0, 4);
          if (digits !== raw) cvc.setValue(digits, { emitEvent: false });
        }),
      ];

      onCleanup(() => subscriptions.forEach((subscription) => subscription.unsubscribe()));
    });
  }

  protected error(field: keyof CardFormControls): string | null {
    this.revision();
    return controlError(this.form().controls[field], MESSAGES[field]);
  }

  protected tone(card: TestCard): string {
    return TONE_CLASSES[card.tone];
  }

  /** One click fills the form with a demo card, expiry and CVC included. */
  protected useTestCard(card: TestCard): void {
    const group = this.form();
    group.patchValue({
      number: maskCardNumber(card.number),
      expiry: group.controls.expiry.value || '12/30',
      cvc: group.controls.cvc.value || '123',
      holder_name: group.controls.holder_name.value || 'Mario Rossi',
    });
    group.markAllAsTouched();
  }
}
