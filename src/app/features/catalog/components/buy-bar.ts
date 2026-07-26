/**
 * Barra d'acquisto appiccicata in basso, solo su schermi piccoli.
 *
 * Su mobile la scheda prodotto è lunga: quando l'utente arriva alle recensioni il pulsante
 * d'acquisto è due schermate sopra. Questa barra lo tiene sempre a portata di pollice con il
 * prezzo accanto, così non serve risalire per ricordarselo.
 *
 * `pb-[env(safe-area-inset-bottom)]` evita che la barra finisca sotto la maniglia dell'iPhone.
 */
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { UiButton, UiPrice } from '../../../shared/ui';

@Component({
  selector: 'app-buy-bar',
  imports: [UiButton, UiPrice],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'fixed inset-x-0 bottom-0 z-30 block border-t border-subtle bg-surface/95 backdrop-blur lg:hidden',
  },
  template: `
    <div
      class="container-page flex items-center justify-between gap-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div class="min-w-0">
        <p class="truncate text-xs text-muted">{{ productName() }}</p>
        <ui-price
          [cents]="priceCents()"
          [currency]="currency()"
          [compareAtCents]="compareAtCents()"
          [showDiscount]="false"
        />
      </div>

      <ui-button size="lg" [disabled]="disabled()" [loading]="loading()" (click)="added.emit()">
        {{ inStock() ? 'Aggiungi' : 'Esaurito' }}
      </ui-button>
    </div>
  `,
})
export class BuyBar {
  readonly productName = input('');
  readonly priceCents = input.required<number>();
  readonly compareAtCents = input<number | null>(null);
  readonly currency = input('EUR');
  readonly inStock = input(true);
  readonly disabled = input(false);
  readonly loading = input(false);

  readonly added = output<void>();
}
