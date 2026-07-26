/**
 * Sintesi delle valutazioni: media, totale e distribuzione delle stelle.
 *
 * La distribuzione si calcola sulle recensioni **realmente caricate**: il contratto non
 * espone un istogramma. Per questo la scheda prodotto la passa solo quando ha in mano
 * tutte le recensioni del prodotto — mostrare un grafico costruito su una pagina sola
 * sarebbe un dato falso, e un dato falso è peggio di un dato assente.
 */
import { ChangeDetectionStrategy, Component, computed, input, numberAttribute, output } from '@angular/core';

import { UiRating } from '../../../shared/ui';

interface StarRow {
  stars: number;
  count: number;
  percent: number;
}

@Component({
  selector: 'app-review-summary',
  imports: [UiRating],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-8">
      <div class="shrink-0 text-center sm:text-left">
        <p class="text-4xl font-semibold text-strong tabular">{{ averageLabel() }}</p>
        <ui-rating class="mt-1" [value]="average()" size="md" />
        <p class="mt-1 text-xs text-muted">
          {{ count() }} {{ count() === 1 ? 'recensione' : 'recensioni' }}
        </p>
      </div>

      @if (rows(); as bars) {
        <ul class="min-w-0 flex-1 space-y-1.5" role="list">
          @for (row of bars; track row.stars) {
            <li class="flex items-center gap-3">
              <span class="w-14 shrink-0 text-xs text-muted tabular">{{ starsLabel(row.stars) }}</span>
              <span
                class="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-sunken"
                role="img"
                [attr.aria-label]="barLabel(row)"
              >
                <span class="block h-full rounded-full bg-warning" [style.width.%]="row.percent"></span>
              </span>
              <span class="w-6 shrink-0 text-right text-xs text-muted tabular">{{ row.count }}</span>
            </li>
          }
        </ul>
      }
    </div>

    @if (canReview()) {
      <button
        type="button"
        class="mt-5 text-sm font-medium text-brand underline decoration-1 underline-offset-4 transition-colors duration-150 hover:text-brand-hover focus-ring motion-reduce:transition-none"
        (click)="writeRequested.emit()"
      >
        Scrivi una recensione
      </button>
    }
  `,
})
export class ReviewSummary {
  readonly average = input(0, { transform: numberAttribute });
  readonly count = input(0, { transform: numberAttribute });
  /** Conteggi da 1 a 5 stelle, oppure `null` quando il dato è incompleto. */
  readonly distribution = input<readonly number[] | null>(null);
  readonly canReview = input(false);

  readonly writeRequested = output<void>();

  protected readonly averageLabel = computed(() =>
    new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
      this.average(),
    ),
  );

  /** `1 stella` / `4 stelle`: l'italiano non ha il plurale invariabile dell'inglese. */
  protected starsLabel(stars: number): string {
    return stars === 1 ? '1 stella' : `${stars} stelle`;
  }

  protected barLabel(row: StarRow): string {
    const reviews = row.count === 1 ? '1 recensione' : `${row.count} recensioni`;
    return `${reviews} con ${this.starsLabel(row.stars)}`;
  }

  protected readonly rows = computed<StarRow[] | null>(() => {
    const distribution = this.distribution();
    if (!distribution || distribution.length !== 5) return null;
    const total = distribution.reduce((sum, value) => sum + value, 0);
    if (total === 0) return null;
    return [5, 4, 3, 2, 1].map((stars) => {
      const count = distribution[stars - 1] ?? 0;
      return { stars, count, percent: Math.round((count / total) * 100) };
    });
  });
}
