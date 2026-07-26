import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  numberAttribute,
} from '@angular/core';

import { cx, uiFormatCents, UiSize } from './types';

const VALUE_SIZE: Record<UiSize, string> = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-2xl',
};

const COMPARE_SIZE: Record<UiSize, string> = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
};

/**
 * Prezzo. Riceve **centesimi interi** (regola del progetto: il denaro non è mai
 * un float) e li formatta in it-IT con `Intl`, che funziona identico su server e
 * browser: nessuna differenza di idratazione.
 *
 * Con `compareAtCents` mostra il prezzo barrato e la percentuale di sconto.
 *
 * ```html
 * <ui-price [cents]="129900" [compareAtCents]="149900" size="lg" />
 * ```
 */
@Component({
  selector: 'ui-price',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex flex-wrap items-baseline gap-x-2 gap-y-1' },
  template: `
    <span [class]="valueClasses()">{{ formatted() }}</span>

    @if (hasDiscount()) {
      <span class="sr-only">Prezzo precedente</span>
      <s [class]="compareClasses()">{{ compareFormatted() }}</s>

      @if (showDiscount()) {
        <span
          class="rounded-full bg-danger-subtle px-1.5 py-0.5 text-xs font-semibold text-danger tabular"
        >
          −{{ discountPercent() }}%
        </span>
      }
    }
  `,
})
export class UiPrice {
  /** Importo in centesimi. */
  readonly cents = input.required<number, unknown>({ transform: numberAttribute });
  readonly currency = input('EUR');
  /** Prezzo pieno da barrare (listino, prezzo prima dello sconto). */
  readonly compareAtCents = input<number | null>(null);
  readonly size = input<UiSize>('md');
  readonly showDiscount = input(true, { transform: booleanAttribute });
  /** Prezzo in evidenza (colore accento): usato quando è scontato. */
  readonly emphasis = input(false, { transform: booleanAttribute });

  protected readonly formatted = computed(() => uiFormatCents(this.cents(), this.currency()));

  protected readonly hasDiscount = computed(() => {
    const compare = this.compareAtCents();
    return compare !== null && compare > this.cents();
  });

  protected readonly compareFormatted = computed(() =>
    uiFormatCents(this.compareAtCents() ?? 0, this.currency()),
  );

  protected readonly discountPercent = computed(() => {
    const compare = this.compareAtCents();
    if (compare === null || compare <= 0) return 0;
    return Math.round(((compare - this.cents()) / compare) * 100);
  });

  protected readonly valueClasses = computed(() =>
    cx(
      'font-semibold tracking-tight tabular',
      VALUE_SIZE[this.size()],
      this.emphasis() || (this.hasDiscount() && this.size() === 'lg')
        ? 'text-danger'
        : 'text-strong',
    ),
  );

  protected readonly compareClasses = computed(() =>
    cx('text-muted decoration-1 tabular', COMPARE_SIZE[this.size()]),
  );
}
