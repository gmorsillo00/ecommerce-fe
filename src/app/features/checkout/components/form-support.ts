/**
 * Shared plumbing for the checkout forms: reusable validators, typed `FormGroup`
 * factories, input masks and the bridge that makes form state visible to signals.
 *
 * Why the bridge exists (`formRevision`): a `FormControl` is not a signal. In a
 * zoneless application a DOM listener living inside `ui-input` marks *that* view
 * dirty, not the view of the component that renders the error message. Without a
 * signal to depend on, `[error]="..."` would never be re-evaluated and the user
 * would fill a broken form without ever seeing why. Every event of the group
 * bumps a counter; reading that counter inside the accessor methods is what
 * schedules the redraw.
 */
import { DestroyRef, Signal, effect, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ValidationErrors,
  Validators,
} from '@angular/forms';

import type { AddressInput, ConfirmPaymentInput } from '../../../core/api/models';

// ─────────────────────────────────────────────────────────────────────────────
// Reactive bridge
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Signal that changes on every event of `form` (value, status, touched, pristine).
 * Must be called from an injection context; the subscription dies with the owner.
 */
export function formRevision(form: Signal<AbstractControl>): Signal<number> {
  const revision = signal(0);

  effect((onCleanup) => {
    const subscription = form().events.subscribe(() => revision.update((n) => n + 1));
    onCleanup(() => subscription.unsubscribe());
  });

  return revision.asReadonly();
}

/** Same bridge for a control that is already available (stores, not components). */
export function controlRevision(control: AbstractControl): Signal<number> {
  const revision = signal(0);
  const subscription = control.events.subscribe(() => revision.update((n) => n + 1));
  inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  return revision.asReadonly();
}

/**
 * First applicable message for a control, or `null` when there is nothing to say.
 * An untouched control is never shown as wrong: red on a field never typed in is
 * noise, not help.
 */
export function controlError(
  control: AbstractControl | null | undefined,
  messages: Readonly<Record<string, string>>,
): string | null {
  if (!control || !control.touched) return null;
  const errors: ValidationErrors | null = control.errors;
  if (!errors) return null;
  for (const key of Object.keys(errors)) {
    const message = messages[key];
    if (message) return message;
  }
  // `server` carries the backend message verbatim (VALIDATION_ERROR details.fields).
  const server = errors['server'];
  if (typeof server === 'string') return server;
  return 'Il valore inserito non è valido.';
}

// ─────────────────────────────────────────────────────────────────────────────
// Validators
// ─────────────────────────────────────────────────────────────────────────────

const POSTAL_CODE = /^\d{5}$/;
const PROVINCE = /^[A-Za-z]{2}$/;
const PHONE = /^\+?[\d\s().-]{6,20}$/;
const EXPIRY = /^(\d{2})\s*\/\s*(\d{2})$/;

/** Italian postal code: exactly five digits. Empty is left to `required`. */
export function italianPostalCode(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  return POSTAL_CODE.test(value) ? null : { postalCode: true };
}

/** Province initials: two letters. Normalised to upper case by the form itself. */
export function italianProvince(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  return PROVINCE.test(value) ? null : { province: true };
}

/** Phone number is optional: only a wrong one is an error. */
export function optionalPhone(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  return PHONE.test(value) ? null : { phone: true };
}

/** Luhn checksum: catches the single mistyped digit before the network does. */
export function luhnValid(digits: string): boolean {
  if (digits.length < 12) return false;
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let value = digits.charCodeAt(index) - 48;
    if (value < 0 || value > 9) return false;
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Card number: 13..19 digits and a valid Luhn checksum. */
export function cardNumberValidator(control: AbstractControl): ValidationErrors | null {
  const digits = onlyDigits(String(control.value ?? ''));
  if (!digits) return null;
  if (digits.length < 13 || digits.length > 19) return { cardLength: true };
  return luhnValid(digits) ? null : { luhn: true };
}

/** Expiry date `MM/AA`, month 1..12, not in the past. */
export function cardExpiryValidator(control: AbstractControl): ValidationErrors | null {
  const raw = String(control.value ?? '').trim();
  if (!raw) return null;
  const match = EXPIRY.exec(raw);
  if (!match) return { expiryFormat: true };

  const month = Number.parseInt(match[1], 10);
  const year = 2000 + Number.parseInt(match[2], 10);
  if (month < 1 || month > 12) return { expiryMonth: true };

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (year < currentYear || (year === currentYear && month < currentMonth)) {
    return { expired: true };
  }
  return null;
}

/** CVC: three digits (four on Amex). */
export function cvcValidator(control: AbstractControl): ValidationErrors | null {
  const digits = onlyDigits(String(control.value ?? ''));
  if (!digits) return null;
  return digits.length === 3 || digits.length === 4 ? null : { cvc: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Masks
// ─────────────────────────────────────────────────────────────────────────────

export function onlyDigits(value: string): string {
  return value.replace(/\D+/g, '');
}

/** `4242424242424242` → `4242 4242 4242 4242`, capped at 19 digits. */
export function maskCardNumber(value: string): string {
  const digits = onlyDigits(value).slice(0, 19);
  const groups: string[] = [];
  for (let index = 0; index < digits.length; index += 4) {
    groups.push(digits.slice(index, index + 4));
  }
  return groups.join(' ');
}

/** `1230` → `12/30`. The slash appears as soon as the month is complete. */
export function maskExpiry(value: string): string {
  const digits = onlyDigits(value).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Address form
// ─────────────────────────────────────────────────────────────────────────────

export interface AddressFormControls {
  first_name: FormControl<string>;
  last_name: FormControl<string>;
  company: FormControl<string>;
  line1: FormControl<string>;
  line2: FormControl<string>;
  postal_code: FormControl<string>;
  city: FormControl<string>;
  province: FormControl<string>;
  country_code: FormControl<string>;
  phone: FormControl<string>;
}

export type AddressFormGroup = FormGroup<AddressFormControls>;

export function createAddressForm(fb: NonNullableFormBuilder): AddressFormGroup {
  return fb.group<AddressFormControls>({
    first_name: fb.control('', [Validators.required, Validators.maxLength(80)]),
    last_name: fb.control('', [Validators.required, Validators.maxLength(80)]),
    company: fb.control('', [Validators.maxLength(120)]),
    line1: fb.control('', [Validators.required, Validators.maxLength(160)]),
    line2: fb.control('', [Validators.maxLength(160)]),
    postal_code: fb.control('', [Validators.required, italianPostalCode]),
    city: fb.control('', [Validators.required, Validators.maxLength(80)]),
    province: fb.control('', [Validators.required, italianProvince]),
    country_code: fb.control('IT', [Validators.required]),
    phone: fb.control('', [optionalPhone]),
  });
}

/** Form value → contract payload: trimmed, empty optionals as `null`, province upper case. */
export function toAddressInput(form: AddressFormGroup): AddressInput {
  const value = form.getRawValue();
  const optional = (raw: string): string | null => {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  };
  return {
    first_name: value.first_name.trim(),
    last_name: value.last_name.trim(),
    company: optional(value.company),
    line1: value.line1.trim(),
    line2: optional(value.line2),
    city: value.city.trim(),
    province: value.province.trim().toUpperCase(),
    postal_code: value.postal_code.trim(),
    country_code: (value.country_code || 'IT').toUpperCase(),
    phone: optional(value.phone),
  };
}

/** Fills the form from a saved address without firing a validation storm. */
export function patchAddressForm(form: AddressFormGroup, address: AddressInput): void {
  form.patchValue({
    first_name: address.first_name ?? '',
    last_name: address.last_name ?? '',
    company: address.company ?? '',
    line1: address.line1 ?? '',
    line2: address.line2 ?? '',
    postal_code: address.postal_code ?? '',
    city: address.city ?? '',
    province: (address.province ?? '').toUpperCase(),
    country_code: address.country_code || 'IT',
    phone: address.phone ?? '',
  });
  form.markAsPristine();
}

/** Single-line rendering of an address, for the saved-address picker and receipts. */
export function formatAddressLine(address: AddressInput): string {
  const parts = [
    address.line1,
    address.line2 || null,
    `${address.postal_code} ${address.city} (${(address.province ?? '').toUpperCase()})`,
  ].filter((part): part is string => typeof part === 'string' && part.trim().length > 0);
  return parts.join(', ');
}

// ─────────────────────────────────────────────────────────────────────────────
// Card form
// ─────────────────────────────────────────────────────────────────────────────

export interface CardFormControls {
  holder_name: FormControl<string>;
  number: FormControl<string>;
  expiry: FormControl<string>;
  cvc: FormControl<string>;
}

export type CardFormGroup = FormGroup<CardFormControls>;

export function createCardForm(fb: NonNullableFormBuilder): CardFormGroup {
  return fb.group<CardFormControls>({
    holder_name: fb.control('', [Validators.required, Validators.maxLength(120)]),
    number: fb.control('', [Validators.required, cardNumberValidator]),
    expiry: fb.control('', [Validators.required, cardExpiryValidator]),
    cvc: fb.control('', [Validators.required, cvcValidator]),
  });
}

/** Card form → `POST /payments/{id}/confirm` body (digits only, month/year split). */
export function toConfirmPaymentInput(form: CardFormGroup): ConfirmPaymentInput {
  const value = form.getRawValue();
  const match = EXPIRY.exec(value.expiry.trim());
  return {
    card_number: onlyDigits(value.number),
    exp_month: match ? Number.parseInt(match[1], 10) : 0,
    exp_year: match ? 2000 + Number.parseInt(match[2], 10) : 0,
    cvc: onlyDigits(value.cvc),
    holder_name: value.holder_name.trim(),
  };
}

/** Demo cards, shown in clear text: this environment exists to be tried out. */
export interface TestCard {
  number: string;
  label: string;
  outcome: string;
  tone: 'success' | 'danger' | 'info';
}

export const TEST_CARDS: readonly TestCard[] = [
  {
    number: '4242 4242 4242 4242',
    label: 'Pagamento riuscito',
    outcome: 'L’ordine passa a «Pagato» appena arriva la notifica del provider.',
    tone: 'success',
  },
  {
    number: '4000 0000 0000 0002',
    label: 'Carta rifiutata',
    outcome: 'Mostra il motivo del rifiuto e permette di riprovare con un’altra carta.',
    tone: 'danger',
  },
  {
    number: '4000 0000 0000 3220',
    label: 'Richiede 3-D Secure',
    outcome: 'Apre la verifica della banca: si conferma e l’incasso arriva dopo pochi secondi.',
    tone: 'info',
  },
];
