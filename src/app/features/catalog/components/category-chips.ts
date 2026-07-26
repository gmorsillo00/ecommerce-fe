/**
 * Selettore rapido di categoria: una fila di chip scorrevole in orizzontale.
 *
 * Sono `<button>` e non link perché la scelta si riflette nella query string tramite lo
 * store (che poi naviga): un `<a>` qui duplicherebbe la logica di costruzione dell'URL.
 * La navigazione per categoria «pulita» (`/catalogo/tessili`) resta in testata e nel footer.
 */
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { Category } from '../../../core/api/models';
import { cx } from '../../../shared/ui';

@Component({
  selector: 'app-category-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 no-scrollbar"
      role="group"
      aria-label="Filtra per categoria"
    >
      <button type="button" [class]="chipClasses(active() === null)" (click)="selected.emit(null)">
        Tutto
        <span class="text-xs opacity-70">{{ totalCount() }}</span>
      </button>

      @for (category of categories(); track category.slug) {
        <button
          type="button"
          [class]="chipClasses(active() === category.slug)"
          [attr.aria-pressed]="active() === category.slug"
          (click)="selected.emit(category.slug)"
        >
          {{ category.name }}
          <span class="text-xs opacity-70">{{ category.product_count }}</span>
        </button>
      }
    </div>
  `,
})
export class CategoryChips {
  readonly categories = input<readonly Category[]>([]);
  readonly active = input<string | null>(null);
  readonly totalCount = input<number>(0);

  readonly selected = output<string | null>();

  protected chipClasses(isActive: boolean): string {
    return cx(
      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium',
      'transition-colors duration-150 ease-out focus-ring motion-reduce:transition-none',
      isActive
        ? 'border-brand bg-brand text-on-brand'
        : 'border-subtle bg-surface-raised text-default hover:border-input hover:text-strong',
    );
  }
}
