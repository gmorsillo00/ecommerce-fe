/**
 * Address form (shipping or billing).
 *
 * The `FormGroup` arrives from outside so that switching step — which destroys
 * this component — cannot lose what was typed. Two masks run here because they
 * remove a whole class of 422s: the postal code accepts digits only and stops at
 * five, the province is upper-cased and stops at two letters.
 */
import { ChangeDetectionStrategy, Component, effect, input, output } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';

import type { Address } from '../../../core/api/models';
import { UiInput } from '../../../shared/ui/input';
import {
  type AddressFormControls,
  type AddressFormGroup,
  controlError,
  formRevision,
  formatAddressLine,
  onlyDigits,
} from './form-support';

const MESSAGES: Readonly<Record<keyof AddressFormControls, Record<string, string>>> = {
  first_name: { required: 'Il nome è obbligatorio.', maxlength: 'Massimo 80 caratteri.' },
  last_name: { required: 'Il cognome è obbligatorio.', maxlength: 'Massimo 80 caratteri.' },
  company: { maxlength: 'Massimo 120 caratteri.' },
  line1: { required: 'Indirizzo e numero civico sono obbligatori.', maxlength: 'Massimo 160 caratteri.' },
  line2: { maxlength: 'Massimo 160 caratteri.' },
  postal_code: { required: 'Il CAP è obbligatorio.', postalCode: 'Il CAP italiano ha 5 cifre.' },
  city: { required: 'La città è obbligatoria.', maxlength: 'Massimo 80 caratteri.' },
  province: {
    required: 'La provincia è obbligatoria.',
    province: 'Usa la sigla di due lettere, per esempio MI.',
  },
  country_code: { required: 'Il paese è obbligatorio.' },
  phone: { phone: 'Numero non valido: usa cifre, spazi e il prefisso internazionale.' },
};

@Component({
  selector: 'app-address-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, UiInput],
  host: { class: 'block' },
  template: `
    @if (savedAddresses().length > 0) {
      <fieldset class="mb-6">
        <legend class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
          I tuoi indirizzi salvati
        </legend>
        <div class="grid gap-2 sm:grid-cols-2">
          @for (address of savedAddresses(); track address.id) {
            <button
              type="button"
              class="rounded-xl border border-subtle bg-surface-raised p-3 text-left transition-[border-color,box-shadow] duration-150 hover:border-input focus-ring motion-reduce:transition-none"
              (click)="savedAddressPicked.emit(address)"
            >
              <span class="flex items-center gap-2">
                <span class="truncate text-sm font-medium text-strong">
                  {{ address.first_name }} {{ address.last_name }}
                </span>
                @if (address.is_default_shipping) {
                  <span
                    class="rounded-full bg-brand-subtle px-1.5 py-0.5 text-xs font-medium text-brand"
                  >
                    predefinito
                  </span>
                }
              </span>
              <span class="mt-0.5 block text-xs text-muted">{{ line(address) }}</span>
            </button>
          }
        </div>
      </fieldset>
    }

    <div class="grid gap-4 sm:grid-cols-2" [formGroup]="form()">
      <ui-input
        label="Nome"
        formControlName="first_name"
        autocomplete="given-name"
        required
        [error]="error('first_name')"
      />
      <ui-input
        label="Cognome"
        formControlName="last_name"
        autocomplete="family-name"
        required
        [error]="error('last_name')"
      />

      <ui-input
        class="sm:col-span-2"
        label="Azienda (facoltativo)"
        formControlName="company"
        autocomplete="organization"
        [error]="error('company')"
      />

      <ui-input
        class="sm:col-span-2"
        label="Indirizzo"
        formControlName="line1"
        autocomplete="address-line1"
        placeholder="Via e numero civico"
        required
        [error]="error('line1')"
      />
      <ui-input
        class="sm:col-span-2"
        label="Scala, interno, presso (facoltativo)"
        formControlName="line2"
        autocomplete="address-line2"
        [error]="error('line2')"
      />

      <ui-input
        label="CAP"
        formControlName="postal_code"
        autocomplete="postal-code"
        inputmode="numeric"
        [maxlength]="5"
        required
        [error]="error('postal_code')"
      />
      <ui-input
        label="Città"
        formControlName="city"
        autocomplete="address-level2"
        required
        [error]="error('city')"
      />

      <ui-input
        label="Provincia"
        formControlName="province"
        autocomplete="address-level1"
        placeholder="MI"
        [maxlength]="2"
        required
        hint="Sigla di due lettere"
        [error]="error('province')"
      />
      <ui-input
        label="Paese"
        formControlName="country_code"
        autocomplete="country"
        readonly
        hint="Spediamo solo in Italia"
        [error]="error('country_code')"
      />

      <ui-input
        class="sm:col-span-2"
        label="Telefono (facoltativo)"
        formControlName="phone"
        type="tel"
        autocomplete="tel"
        inputmode="tel"
        hint="Lo usiamo solo se il corriere ha bisogno di contattarti"
        [error]="error('phone')"
      />
    </div>
  `,
})
export class AddressForm {
  readonly form = input.required<AddressFormGroup>();
  /** Saved addresses of the signed-in customer; empty for a guest. */
  readonly savedAddresses = input<readonly Address[]>([]);

  readonly savedAddressPicked = output<Address>();

  /** Bridge between the non-reactive form and change detection. */
  private readonly revision = formRevision(this.form);

  protected readonly line = formatAddressLine;

  constructor() {
    // Masks: applied without emitting, so no validation storm and no loop.
    effect((onCleanup) => {
      const group = this.form();
      const postalCode = group.controls.postal_code;
      const province = group.controls.province;

      const subscriptions = [
        postalCode.valueChanges.subscribe((raw) => {
          const cleaned = onlyDigits(raw).slice(0, 5);
          if (cleaned !== raw) postalCode.setValue(cleaned, { emitEvent: false });
        }),
        province.valueChanges.subscribe((raw) => {
          const cleaned = raw.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
          if (cleaned !== raw) province.setValue(cleaned, { emitEvent: false });
        }),
      ];

      onCleanup(() => subscriptions.forEach((subscription) => subscription.unsubscribe()));
    });
  }

  protected error(field: keyof AddressFormControls): string | null {
    this.revision();
    return controlError(this.form().controls[field], MESSAGES[field]);
  }
}
