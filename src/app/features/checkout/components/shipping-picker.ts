/**
 * Shipping method.
 *
 * Prices come from `POST /checkout/quote` and are **effective**: the free-shipping
 * threshold and the coupon are already applied, so «Gratuita» here means gratis on
 * the invoice too. Nothing is computed on this side.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { ShippingMethod, ShippingOption } from '../../../core/api/models';
import { formatMoney } from '../../../core/utils/money';
import { pluralize } from '../../../core/utils/labels';
import { UiRadioGroup, type UiRadioOption } from '../../../shared/ui/radio-group';
import { UiSkeleton } from '../../../shared/ui/skeleton';

@Component({
  selector: 'app-shipping-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiRadioGroup, UiSkeleton],
  host: { class: 'block' },
  template: `
    @if (loading() && options().length === 0) {
      <div class="grid gap-2">
        <ui-skeleton variant="rect" height="4.5rem" />
        <ui-skeleton variant="rect" height="4.5rem" />
      </div>
    } @else if (options().length === 0) {
      <p class="rounded-xl border border-dashed border-subtle px-4 py-6 text-center text-sm text-muted">
        Completa l’indirizzo di spedizione per vedere i metodi disponibili e i tempi di consegna.
      </p>
    } @else {
      <ui-radio-group
        label="Metodo di spedizione"
        name="shipping-method"
        card
        [options]="radioOptions()"
        [value]="selected()"
        [disabled]="loading()"
        (valueChange)="pick($event)"
      />
      @if (loading()) {
        <p class="mt-2 text-xs text-muted" aria-live="polite">Aggiorno i totali…</p>
      }
    }
  `,
})
export class ShippingPicker {
  readonly options = input<readonly ShippingOption[]>([]);
  readonly selected = input.required<ShippingMethod>();
  readonly currency = input('EUR');
  readonly loading = input(false);

  readonly changed = output<ShippingMethod>();

  protected readonly radioOptions = computed<readonly UiRadioOption[]>(() =>
    this.options().map((option) => ({
      value: option.code,
      label: option.label,
      description: `${this.priceLabel(option.price_cents)} · consegna in ${option.eta_days} ${pluralize(
        option.eta_days,
        'giorno lavorativo',
        'giorni lavorativi',
      )}`,
    })),
  );

  protected pick(value: string): void {
    if (value === this.selected()) return;
    this.changed.emit(value as ShippingMethod);
  }

  private priceLabel(cents: number): string {
    return cents === 0 ? 'Gratuita' : formatMoney(cents, this.currency());
  }
}
