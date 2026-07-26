/**
 * Pannello dei filtri: categoria, fascia di prezzo, solo disponibili.
 *
 * Componente puramente presentazionale: riceve i filtri correnti e le categorie, emette
 * l'intenzione dell'utente. Chi decide cosa farne (e quindi come cambia l'URL) è lo store.
 * Lo stesso pannello viene usato in colonna su desktop e dentro un drawer su mobile: una
 * sola implementazione, nessuna variante da tenere allineata.
 *
 * La categoria è un vero gruppo di radio: si sceglie **una** categoria, e con «Tutte» si
 * torna indietro senza dover cercare una X.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { Category } from '../../../core/api/models';
import { UiButton, UiCheckbox, UiRadioGroup, type UiRadioOption } from '../../../shared/ui';
import type { CatalogFilters } from '../catalog.store';
import { PriceRange } from './price-range';

@Component({
  selector: 'app-filters-panel',
  imports: [PriceRange, UiButton, UiCheckbox, UiRadioGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex flex-col gap-6">
      <ui-radio-group
        label="Categoria"
        name="catalog-category"
        [options]="categoryOptions()"
        [value]="filters().category ?? ''"
        (valueChange)="categoryChanged.emit($event === '' ? null : $event)"
      />

      <hr class="border-subtle" />

      <app-price-range
        [minEuro]="filters().minEuro"
        [maxEuro]="filters().maxEuro"
        (changed)="priceChanged.emit($event)"
      />

      <hr class="border-subtle" />

      <ui-checkbox
        label="Solo articoli disponibili"
        hint="Nasconde ciò che è esaurito"
        [checked]="filters().inStockOnly"
        (checkedChange)="stockChanged.emit($event)"
      />

      @if (hasActiveFilters()) {
        <ui-button variant="secondary" size="sm" fullWidth (click)="cleared.emit()">
          Azzera i filtri
        </ui-button>
      }
    </div>
  `,
})
export class FiltersPanel {
  readonly categories = input<readonly Category[]>([]);
  readonly filters = input.required<CatalogFilters>();
  readonly hasActiveFilters = input(false);

  readonly categoryChanged = output<string | null>();
  readonly priceChanged = output<{ min: number | null; max: number | null }>();
  readonly stockChanged = output<boolean>();
  readonly cleared = output<void>();

  protected readonly categoryOptions = computed<UiRadioOption[]>(() => [
    { value: '', label: 'Tutte le categorie' },
    ...this.categories().map((category) => ({
      value: category.slug,
      label: category.name,
      description: `${category.product_count} ${category.product_count === 1 ? 'prodotto' : 'prodotti'}`,
    })),
  ]);
}
