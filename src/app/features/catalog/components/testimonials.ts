/**
 * Prova sociale: le recensioni migliori, ognuna attaccata al prodotto di cui parla.
 *
 * Una citazione anonima («Fantastico! — M.R.») non convince nessuno. Qui ogni recensione
 * porta il nome di chi l'ha scritta, la data e il link al prodotto: verificabile, e per
 * il visitatore è anche una scorciatoia d'acquisto.
 */
import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { ProductListItem, Review } from '../../../core/api/models';
import { formatDate } from '../../../core/utils/date';
import { UiRating } from '../../../shared/ui';

/** Recensione già accoppiata al suo prodotto. */
export interface ReviewHighlight {
  review: Review;
  product: ProductListItem;
}

@Component({
  selector: 'app-testimonials',
  imports: [NgOptimizedImage, RouterLink, UiRating],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ul class="grid gap-4 sm:gap-5 lg:grid-cols-3" role="list">
      @for (item of highlights(); track item.review.id) {
        <li class="flex">
          <figure
            class="flex flex-1 flex-col rounded-2xl border border-subtle bg-surface-raised p-5 shadow-xs"
          >
            <ui-rating size="sm" [value]="item.review.rating" />

            @if (item.review.title) {
              <figcaption class="mt-3 text-sm font-semibold text-strong">
                {{ item.review.title }}
              </figcaption>
            }

            <blockquote class="mt-2 flex-1 text-sm leading-relaxed text-default">
              “{{ item.review.body }}”
            </blockquote>

            <p class="mt-3 text-xs text-muted">
              {{ item.review.author_name }} ·
              <time [attr.datetime]="item.review.created_at">{{ date(item.review.created_at) }}</time>
            </p>

            <a
              [routerLink]="['/prodotto', item.product.slug]"
              class="group mt-4 flex items-center gap-3 rounded-lg border border-subtle bg-surface p-2 transition-colors duration-150 hover:bg-surface-sunken focus-ring motion-reduce:transition-none"
            >
              @if (item.product.image_url; as imageUrl) {
                <img
                  [ngSrc]="imageUrl"
                  [alt]="item.product.image_alt ?? item.product.name"
                  width="120"
                  height="120"
                  class="size-12 shrink-0 rounded-md object-cover"
                />
              }
              <span class="min-w-0 flex-1">
                <span class="block truncate text-xs font-medium text-strong">
                  {{ item.product.name }}
                </span>
                <span class="block text-xs text-muted">Vedi il prodotto</span>
              </span>
              <svg
                class="size-4 shrink-0 text-muted transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m6 3 5 5-5 5" />
              </svg>
            </a>
          </figure>
        </li>
      }
    </ul>
  `,
})
export class Testimonials {
  readonly highlights = input<readonly ReviewHighlight[]>([]);

  protected readonly date = formatDate;
}
