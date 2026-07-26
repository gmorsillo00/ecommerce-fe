/**
 * Elenco delle recensioni, paginato.
 *
 * Le recensioni sono contenuto: stanno nell'HTML servito dal server, non dietro un click.
 * Ogni voce è un `<article>` con `<time datetime>` leggibile dalle macchine.
 */
import { ChangeDetectionStrategy, Component, input, numberAttribute, output } from '@angular/core';

import type { Review } from '../../../core/api/models';
import { formatDate } from '../../../core/utils/date';
import { UiPagination, UiRating, UiSkeleton } from '../../../shared/ui';

@Component({
  selector: 'app-review-list',
  imports: [UiPagination, UiRating, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (loading()) {
      <div class="space-y-6" aria-busy="true">
        @for (placeholder of [1, 2, 3]; track $index) {
          <div class="space-y-2">
            <ui-skeleton width="30%" />
            <ui-skeleton [lines]="2" />
          </div>
        }
      </div>
    } @else if (reviews().length === 0) {
      <p class="text-sm text-muted">
        Nessuna recensione per ora. Se hai acquistato questo articolo, la tua opinione è la
        prima che gli altri leggeranno.
      </p>
    } @else {
      <ul class="divide-y divide-subtle" role="list">
        @for (review of reviews(); track review.id) {
          <li class="py-5 first:pt-0">
            <article>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <ui-rating size="sm" [value]="review.rating" />
                @if (review.title) {
                  <h4 class="text-sm font-semibold text-strong">{{ review.title }}</h4>
                }
              </div>

              <p class="mt-2 max-w-prose text-sm leading-relaxed text-default">{{ review.body }}</p>

              <p class="mt-2 text-xs text-muted">
                {{ review.author_name }} ·
                <time [attr.datetime]="review.created_at">{{ date(review.created_at) }}</time>
              </p>
            </article>
          </li>
        }
      </ul>

      <ui-pagination
        class="mt-6"
        [page]="page()"
        [total]="total()"
        [pageSize]="pageSize()"
        (pageChange)="pageChanged.emit($event)"
      />
    }
  `,
})
export class ReviewList {
  readonly reviews = input<readonly Review[]>([]);
  readonly loading = input(false);
  readonly total = input(0, { transform: numberAttribute });
  readonly page = input(1, { transform: numberAttribute });
  readonly pageSize = input(10, { transform: numberAttribute });

  readonly pageChanged = output<number>();

  protected readonly date = formatDate;
}
