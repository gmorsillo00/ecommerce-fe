/**
 * Scheda di un indirizzo della rubrica.
 *
 * Componente presentazionale: mostra e chiede. Le azioni sono `output` e la pagina decide
 * cosa farne, così la card non conosce né l'API né i dialog di conferma.
 *
 * I badge «predefinito» sono due perché il backend tiene due preferenze separate
 * (`is_default_shipping`, `is_default_billing`) e un solo badge «predefinito» mentirebbe.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { Address } from '../../../core/api/models';
import { UiBadge, UiButton, UiCard } from '../../../shared/ui';

@Component({
  selector: 'app-address-card',
  imports: [UiBadge, UiButton, UiCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ui-card [selected]="isDefault()">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="truncate font-semibold text-strong">{{ fullName() }}</p>
          @if (address().company) {
            <p class="truncate text-sm text-muted">{{ address().company }}</p>
          }
        </div>

        <div class="flex shrink-0 flex-wrap justify-end gap-1">
          @if (address().is_default_shipping) {
            <ui-badge tone="brand" size="sm">Spedizione</ui-badge>
          }
          @if (address().is_default_billing) {
            <ui-badge tone="info" size="sm">Fatturazione</ui-badge>
          }
        </div>
      </div>

      <address class="mt-3 space-y-0.5 text-sm text-default not-italic">
        <p>{{ address().line1 }}</p>
        @if (address().line2) {
          <p>{{ address().line2 }}</p>
        }
        <p>{{ locality() }}</p>
        @if (address().phone) {
          <p class="text-muted">Tel. {{ address().phone }}</p>
        }
      </address>

      <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-subtle pt-3">
        <ui-button size="sm" variant="secondary" (click)="edit.emit()">Modifica</ui-button>

        @if (!address().is_default_shipping) {
          <ui-button size="sm" variant="ghost" (click)="setDefaultShipping.emit()">
            Usa per la spedizione
          </ui-button>
        }
        @if (!address().is_default_billing) {
          <ui-button size="sm" variant="ghost" (click)="setDefaultBilling.emit()">
            Usa per la fattura
          </ui-button>
        }

        <div class="ml-auto">
          <ui-button
            size="sm"
            variant="ghost"
            [aria-label]="removeLabel()"
            (click)="remove.emit()"
          >
            Elimina
          </ui-button>
        </div>
      </div>
    </ui-card>
  `,
})
export class AddressCard {
  readonly address = input.required<Address>();

  readonly edit = output<void>();
  readonly remove = output<void>();
  readonly setDefaultShipping = output<void>();
  readonly setDefaultBilling = output<void>();

  protected readonly fullName = computed(() => {
    const address = this.address();
    return `${address.first_name} ${address.last_name}`.trim();
  });

  /** `20129 Milano (MI)` — una riga sola, come su una busta. */
  protected readonly locality = computed(() => {
    const address = this.address();
    const province = address.province ? ` (${address.province.toUpperCase()})` : '';
    return `${address.postal_code} ${address.city}${province}`;
  });

  protected readonly isDefault = computed(
    () => this.address().is_default_shipping || this.address().is_default_billing,
  );

  /** Etichetta accessibile: in un elenco di schede «Elimina» da solo non dice quale. */
  protected readonly removeLabel = computed(() => `Elimina l’indirizzo di ${this.fullName()}`);
}
