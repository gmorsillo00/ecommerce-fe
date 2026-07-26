/**
 * Griglia di prodotti con il proprio stato di caricamento.
 *
 * Lo skeleton ha **la stessa forma** delle card e occupa lo stesso spazio: la pagina non
 * salta quando i dati arrivano. Il numero di segnaposto è quello della pagina richiesta,
 * così anche la paginazione resta stabile.
 *
 * Le prime `priorityCount` immagini ricevono `priority`: sono quelle sopra la piega.
 */
import { ChangeDetectionStrategy, Component, computed, input, numberAttribute } from '@angular/core';

import type { ProductListItem } from '../../../core/api/models';
import { UiSkeleton, cx } from '../../../shared/ui';
import { ProductCard } from './product-card';

const COLUMNS = {
  3: 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5',
  4: 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-5',
} as const;

@Component({
  selector: 'app-product-grid',
  imports: [ProductCard, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (loading()) {
      <div [class]="gridClasses()" aria-busy="true" aria-live="polite">
        <span class="sr-only">Caricamento dei prodotti…</span>
        @for (placeholder of placeholders(); track $index) {
          <div class="overflow-hidden rounded-xl border border-subtle bg-surface-raised">
            <ui-skeleton variant="rect" class="aspect-square" />
            <div class="flex flex-col gap-2 p-4">
              <ui-skeleton width="40%" />
              <ui-skeleton [lines]="2" />
              <ui-skeleton width="30%" class="mt-2" />
            </div>
          </div>
        }
      </div>
    } @else {
      <ul [class]="gridClasses()" role="list">
        @for (product of products(); track product.id; let index = $index) {
          <li class="h-full">
            <app-product-card [product]="product" [priority]="index < priorityCount()" />
          </li>
        }
      </ul>
    }
  `,
})
export class ProductGrid {
  readonly products = input<readonly ProductListItem[]>([]);
  readonly loading = input(false);
  /** Colonne massime sui grandi schermi. */
  readonly columns = input<3 | 4>(4);
  readonly skeletonCount = input(12, { transform: numberAttribute });
  readonly priorityCount = input(0, { transform: numberAttribute });

  protected readonly gridClasses = computed(() => cx(COLUMNS[this.columns()]));

  protected readonly placeholders = computed(() =>
    Array.from({ length: Math.max(1, this.skeletonCount()) }),
  );
}
