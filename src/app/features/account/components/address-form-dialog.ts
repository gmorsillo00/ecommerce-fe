/**
 * Creazione e modifica di un indirizzo, in dialog.
 *
 * Il `<form>` **avvolge** il dialog: così il bottone «Salva» che sta nel footer proiettato è
 * comunque un discendente DOM del form e l'invio da tastiera funziona come in una pagina
 * normale, senza `form="id"` né submit finti.
 *
 * I vincoli replicano quelli di `AddressInput` sul backend (lunghezze massime comprese): il
 * 422 non deve essere il modo in cui l'utente scopre che la provincia sono due lettere.
 * Il dialog non parla con l'API: emette `save` e la pagina decide (POST o PATCH).
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
  type ValidationErrors,
} from '@angular/forms';

import type { Address, AddressCreateInput } from '../../../core/api/models';
import { UiButton, UiCheckbox, UiDialog, UiInput, UiSelect, type UiSelectOption } from '../../../shared/ui';
import { controlError } from '../../auth/components/form-errors';

/** Sigla di provincia: due lettere in Italia, fino a quattro per altri paesi. */
function provinceValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  return /^[A-Za-z]{2,4}$/.test(value) ? null : { province: true };
}

/** CAP italiano: cinque cifre. */
function postalCodeValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  return /^\d{5}$/.test(value) ? null : { postalCode: true };
}

const COUNTRIES: readonly UiSelectOption[] = [{ value: 'IT', label: 'Italia' }];

/** Nomi dei campi testuali del form: usati da `fieldError()` nel template. */
type AddressField =
  | 'first_name'
  | 'last_name'
  | 'company'
  | 'line1'
  | 'line2'
  | 'postal_code'
  | 'city'
  | 'province'
  | 'country_code'
  | 'phone';

@Component({
  selector: 'app-address-form-dialog',
  imports: [ReactiveFormsModule, UiButton, UiCheckbox, UiDialog, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <ui-dialog
        [(open)]="open"
        [title]="dialogTitle()"
        description="I campi contrassegnati sono obbligatori per la spedizione."
        size="xl"
        [dismissible]="!saving()"
        [closeOnBackdrop]="!saving()"
        [closeOnEscape]="!saving()"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-input
            label="Nome"
            formControlName="first_name"
            autocomplete="given-name"
            [maxlength]="80"
            required
            [error]="fieldError('first_name')"
          />
          <ui-input
            label="Cognome"
            formControlName="last_name"
            autocomplete="family-name"
            [maxlength]="80"
            required
            [error]="fieldError('last_name')"
          />

          <div class="sm:col-span-2">
            <ui-input
              label="Azienda (facoltativo)"
              formControlName="company"
              autocomplete="organization"
              [maxlength]="120"
              [error]="fieldError('company')"
            />
          </div>

          <div class="sm:col-span-2">
            <ui-input
              label="Indirizzo"
              formControlName="line1"
              autocomplete="address-line1"
              placeholder="Via e numero civico"
              [maxlength]="200"
              required
              [error]="fieldError('line1')"
            />
          </div>

          <div class="sm:col-span-2">
            <ui-input
              label="Scala, interno, presso (facoltativo)"
              formControlName="line2"
              autocomplete="address-line2"
              [maxlength]="200"
              [error]="fieldError('line2')"
            />
          </div>

          <ui-input
            label="CAP"
            formControlName="postal_code"
            autocomplete="postal-code"
            inputmode="numeric"
            placeholder="20129"
            [maxlength]="16"
            required
            [error]="fieldError('postal_code')"
          />
          <ui-input
            label="Città"
            formControlName="city"
            autocomplete="address-level2"
            [maxlength]="120"
            required
            [error]="fieldError('city')"
          />

          <ui-input
            label="Provincia"
            formControlName="province"
            autocomplete="address-level1"
            placeholder="MI"
            [maxlength]="4"
            required
            [error]="fieldError('province')"
          />
          <ui-select
            label="Paese"
            formControlName="country_code"
            [options]="countries"
            hint="Spediamo in Italia."
            required
          />

          <div class="sm:col-span-2">
            <ui-input
              label="Telefono (facoltativo)"
              type="tel"
              formControlName="phone"
              autocomplete="tel"
              inputmode="tel"
              hint="Lo usa solo il corriere, in caso di problemi con la consegna."
              [maxlength]="40"
              [error]="fieldError('phone')"
            />
          </div>

          <div class="space-y-1 border-t border-subtle pt-4 sm:col-span-2">
            <ui-checkbox
              label="Usa come indirizzo di spedizione predefinito"
              formControlName="is_default_shipping"
            />
            <ui-checkbox
              label="Usa come indirizzo di fatturazione predefinito"
              formControlName="is_default_billing"
            />
          </div>
        </div>

        @if (errorMessage(); as message) {
          <div
            class="mt-4 rounded-lg border border-danger/20 bg-danger-subtle px-3 py-2 text-sm text-danger"
            role="alert"
          >
            {{ message }}
          </div>
        }

        <div slot="footer" class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <ui-button variant="secondary" type="button" [disabled]="saving()" (click)="cancel()">
            Annulla
          </ui-button>
          <ui-button type="submit" [loading]="saving()">
            {{ address() ? 'Salva le modifiche' : 'Aggiungi indirizzo' }}
          </ui-button>
        </div>
      </ui-dialog>
    </form>
  `,
})
export class AddressFormDialog {
  readonly open = model(false);
  /** `null` ⇒ creazione. Altrimenti l'indirizzo da modificare. */
  readonly address = input<Address | null>(null);
  readonly saving = input(false);
  readonly errorMessage = input<string | null>(null);

  /** Payload pronto per `POST`/`PATCH /profile/addresses`. */
  readonly save = output<AddressCreateInput>();
  readonly cancelled = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly countries = COUNTRIES;

  protected readonly form = this.fb.group({
    first_name: this.fb.control('', [Validators.required, Validators.maxLength(80)]),
    last_name: this.fb.control('', [Validators.required, Validators.maxLength(80)]),
    company: this.fb.control('', [Validators.maxLength(120)]),
    line1: this.fb.control('', [Validators.required, Validators.maxLength(200)]),
    line2: this.fb.control('', [Validators.maxLength(200)]),
    postal_code: this.fb.control('', [Validators.required, postalCodeValidator]),
    city: this.fb.control('', [Validators.required, Validators.maxLength(120)]),
    province: this.fb.control('', [Validators.required, provinceValidator]),
    country_code: this.fb.control('IT', [Validators.required]),
    phone: this.fb.control('', [Validators.maxLength(40)]),
    is_default_shipping: this.fb.control(false),
    is_default_billing: this.fb.control(false),
  });

  protected readonly dialogTitle = computed(() =>
    this.address() ? 'Modifica indirizzo' : 'Nuovo indirizzo',
  );

  constructor() {
    // Ogni apertura riparte dai dati veri: un dialog che ricorda quello che c'era prima
    // fa salvare l'indirizzo sbagliato.
    effect(() => {
      if (!this.open()) return;
      this.reset(this.address());
    });
  }

  protected fieldError(name: AddressField): string | null {
    return controlError(this.form.controls[name]);
  }

  protected cancel(): void {
    this.open.set(false);
    this.cancelled.emit();
  }

  protected submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const value = this.form.getRawValue();
    this.save.emit({
      first_name: value.first_name.trim(),
      last_name: value.last_name.trim(),
      company: this.optional(value.company),
      line1: value.line1.trim(),
      line2: this.optional(value.line2),
      city: value.city.trim(),
      province: value.province.trim().toUpperCase(),
      postal_code: value.postal_code.trim(),
      country_code: value.country_code.trim().toUpperCase(),
      phone: this.optional(value.phone),
      is_default_shipping: value.is_default_shipping,
      is_default_billing: value.is_default_billing,
    });
  }

  /** Campo facoltativo vuoto ⇒ `null`, non `''`: il backend distingue le due cose. */
  private optional(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private reset(address: Address | null): void {
    this.form.reset({
      first_name: address?.first_name ?? '',
      last_name: address?.last_name ?? '',
      company: address?.company ?? '',
      line1: address?.line1 ?? '',
      line2: address?.line2 ?? '',
      postal_code: address?.postal_code ?? '',
      city: address?.city ?? '',
      province: address?.province ?? '',
      country_code: address?.country_code ?? 'IT',
      phone: address?.phone ?? '',
      is_default_shipping: address?.is_default_shipping ?? false,
      is_default_billing: address?.is_default_billing ?? false,
    });
  }
}
