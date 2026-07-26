/**
 * Fascia delle categorie con immagine.
 *
 * In un negozio di arredo la categoria si riconosce dalla foto prima che dal nome: la prima
 * tessera è larga il doppio perché la categoria più fornita merita più spazio.
 *
 * L'etichetta sta **sotto** la foto, su superficie, e non sovrapposta: un titolo su
 * un'immagine qualsiasi è una scommessa sul contrasto che in tema scuro si perde. Così il
 * testo usa `text-strong` ed è leggibile in entrambi i temi, sempre.
 *
 * Sono link reali (`routerLink`) verso `/catalogo/<slug>`: navigabili e indicizzabili anche
 * senza JavaScript, che è il motivo per cui la home è resa dal server.
 */
import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, numberAttribute } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { Category } from '../../../core/api/models';
import { cx } from '../../../shared/ui';

@Component({
  selector: 'app-category-showcase',
  imports: [NgOptimizedImage, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ul class="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4" role="list">
      @for (category of tiles(); track category.slug; let first = $first) {
        <li [class]="first ? 'col-span-2' : ''">
          <a
            [routerLink]="['/catalogo', category.slug]"
            class="group flex h-full flex-col overflow-hidden rounded-2xl border border-subtle bg-surface-raised transition-[border-color,box-shadow] duration-200 ease-out hover:border-input hover:shadow-md focus-ring motion-reduce:transition-none"
          >
            <span class="block overflow-hidden bg-surface-sunken">
              @if (category.image_url; as imageUrl) {
                <img
                  [ngSrc]="imageUrl"
                  [alt]="category.name"
                  width="800"
                  height="800"
                  [class]="imageClasses(first)"
                />
              } @else {
                <span [class]="imageClasses(first)"></span>
              }
            </span>

            <span class="flex items-center justify-between gap-3 px-4 py-3">
              <span class="min-w-0">
                <span class="block truncate text-sm font-semibold text-strong">
                  {{ category.name }}
                </span>
                <span class="block text-xs text-muted">
                  {{ category.product_count }}
                  {{ category.product_count === 1 ? 'prodotto' : 'prodotti' }}
                </span>
              </span>

              <span
                class="grid size-8 shrink-0 place-items-center rounded-full bg-surface-sunken text-default transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              >
                <svg
                  class="size-4"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="m6 3 5 5-5 5" />
                </svg>
              </span>
            </span>
          </a>
        </li>
      }
    </ul>
  `,
})
export class CategoryShowcase {
  readonly categories = input<readonly Category[]>([]);
  /** 5 tessere: una larga più quattro quadrate, la griglia resta piena. */
  readonly limit = input(5, { transform: numberAttribute });

  protected readonly tiles = computed(() =>
    [...this.categories()]
      .sort((a, b) => b.product_count - a.product_count || a.position - b.position)
      .slice(0, Math.max(1, this.limit())),
  );

  protected imageClasses(first: boolean): string {
    return cx(
      'block w-full object-cover transition-transform duration-500 ease-out',
      'group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100',
      first ? 'aspect-16/9' : 'aspect-square',
    );
  }
}
