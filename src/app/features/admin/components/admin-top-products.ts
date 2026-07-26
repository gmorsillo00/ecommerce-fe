/**
 * Top prodotti per ricavo: miniatura, nome, quantità, ricavo e una barra di confronto.
 *
 * Una sola serie ⇒ un solo colore per tutte le barre. Colorare ogni riga di una tinta
 * diversa (o scurirla dove è più alta) raddoppierebbe un'informazione che la lunghezza
 * della barra e il numero già danno.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { TopProduct } from '../../../core/api/models';
import { formatInteger, formatMoney } from '../../../core/utils';
import { UiSkeleton } from '../../../shared/ui';

interface TopRow extends TopProduct {
  width: number;
  position: number;
}

@Component({
  selector: 'app-admin-top-products',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, UiSkeleton],
  host: { class: 'block' },
  template: `
    @if (loading() && rows().length === 0) {
      <ui-skeleton [lines]="8" />
    } @else if (rows().length === 0) {
      <p class="py-6 text-center text-sm text-muted">Nessuna vendita nel periodo.</p>
    } @else {
      <ol
        [class]="
          'space-y-2 transition-opacity duration-200 motion-reduce:transition-none ' +
          (loading() ? 'opacity-60' : '')
        "
      >
        @for (row of rows(); track row.product_id) {
          <li class="flex items-center gap-3">
            <span class="w-4 shrink-0 text-right text-xs text-muted tabular">{{ row.position }}</span>

            <span
              class="size-9 shrink-0 overflow-hidden rounded-md border border-subtle bg-surface-sunken"
            >
              @if (row.image_url) {
                <img
                  [src]="row.image_url"
                  [alt]="''"
                  class="size-full object-cover"
                  loading="lazy"
                  decoding="async"
                  width="36"
                  height="36"
                />
              }
            </span>

            <span class="min-w-0 flex-1">
              <a
                [routerLink]="['/prodotto', row.slug]"
                class="block truncate text-sm font-medium text-strong hover:text-brand focus-ring"
                >{{ row.name }}</a
              >
              <span class="mt-1 block h-1.5 w-full overflow-hidden rounded-r-sm bg-surface-sunken">
                <span class="block h-full rounded-r-sm bg-brand" [style.width.%]="row.width"></span>
              </span>
            </span>

            <span class="shrink-0 text-right">
              <span class="block text-sm font-semibold text-strong tabular">{{
                money(row.revenue_cents)
              }}</span>
              <span class="block text-xs text-muted tabular"
                >{{ integer(row.qty) }} {{ row.qty === 1 ? 'pezzo' : 'pezzi' }}</span
              >
            </span>
          </li>
        }
      </ol>
    }
  `,
})
export class AdminTopProducts {
  readonly products = input<readonly TopProduct[]>([]);
  readonly currency = input('EUR');
  readonly loading = input(false);

  protected readonly rows = computed<TopRow[]>(() => {
    const products = this.products();
    const max = products.reduce((top, product) => Math.max(top, product.revenue_cents), 0);
    return products.map((product, index) => ({
      ...product,
      position: index + 1,
      width: max === 0 ? 0 : Math.max(2, Math.round((product.revenue_cents / max) * 100)),
    }));
  });

  protected money(cents: number): string {
    return formatMoney(cents, this.currency());
  }

  protected integer(value: number): string {
    return formatInteger(value);
  }
}
