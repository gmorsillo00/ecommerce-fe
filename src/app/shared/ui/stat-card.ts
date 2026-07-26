import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

import { cx, uiFormatDelta } from './types';

/**
 * Riquadro di metrica per la dashboard: etichetta, valore grande, variazione
 * percentuale col segno e sparkline opzionale.
 *
 * Il colore della variazione non è l'unico segnale: c'è sempre il segno (+/-)
 * e la freccia. Con `invertDelta` un valore che cresce diventa rosso (resi,
 * ordini annullati).
 *
 * ```html
 * <ui-stat-card label="Ricavi (30 giorni)" value="12.480,00 €" [delta]="8.4" [sparkline]="series()" />
 * ```
 */
@Component({
  selector: 'ui-stat-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'relative flex flex-col justify-between gap-3 overflow-hidden rounded-xl border border-subtle bg-surface-raised p-4 shadow-xs sm:p-5',
  },
  template: `
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs font-medium tracking-wide text-muted uppercase">{{ label() }}</p>
        <p class="mt-1.5 truncate text-2xl font-semibold tracking-tight text-strong tabular">
          {{ value() }}
        </p>
      </div>
      <span class="shrink-0 text-muted">
        <ng-content select="[slot=icon]" />
      </span>
    </div>

    <div class="flex items-end justify-between gap-3">
      @if (delta() !== null) {
        <p [class]="deltaClasses()">
          <svg
            [class]="arrowClasses()"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9.5v-7M3 5.5 6 2.5l3 3" />
          </svg>
          <span>{{ deltaLabel() }}</span>
          @if (deltaCaption()) {
            <span class="font-normal text-muted">{{ deltaCaption() }}</span>
          }
        </p>
      } @else {
        <span></span>
      }

      @if (sparklinePath()) {
        <svg
          class="h-8 w-24 shrink-0 text-brand"
          viewBox="0 0 100 32"
          preserveAspectRatio="none"
          fill="none"
          aria-hidden="true"
        >
          <path [attr.d]="sparklineArea()" fill="currentColor" class="opacity-10" />
          <path
            [attr.d]="sparklinePath()"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>
      }
    </div>
  `,
})
export class UiStatCard {
  readonly label = input('');
  readonly value = input<string | number>('—');
  /** Variazione percentuale già calcolata (8.4 = +8,4%). `null` la nasconde. */
  readonly delta = input<number | null>(null);
  /** Testo accanto alla variazione, es. «vs 30 giorni prima». */
  readonly deltaCaption = input<string | null>(null);
  /** Per le metriche in cui crescere è una cattiva notizia. */
  readonly invertDelta = input(false, { transform: booleanAttribute });
  readonly sparkline = input<readonly number[] | null>(null);

  protected readonly deltaLabel = computed(() => {
    const delta = this.delta();
    return delta === null ? '' : uiFormatDelta(delta);
  });

  private readonly positive = computed(() => (this.delta() ?? 0) >= 0);

  private readonly good = computed(() => (this.invertDelta() ? !this.positive() : this.positive()));

  protected readonly deltaClasses = computed(() =>
    cx(
      'inline-flex items-center gap-1.5 text-xs font-semibold',
      this.delta() === 0 ? 'text-muted' : this.good() ? 'text-success' : 'text-danger',
    ),
  );

  protected readonly arrowClasses = computed(() =>
    cx('size-3', this.positive() ? '' : 'rotate-180', this.delta() === 0 ? 'hidden' : ''),
  );

  /** Serie normalizzata su una viewBox 100x32, con 4px di margine verticale. */
  private readonly points = computed(() => {
    const values = this.sparkline();
    if (!values || values.length < 2) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const stepX = 100 / (values.length - 1);
    return values.map((value, index) => ({
      x: Number((index * stepX).toFixed(2)),
      y: Number((28 - ((value - min) / span) * 24).toFixed(2)),
    }));
  });

  protected readonly sparklinePath = computed(() => {
    const points = this.points();
    if (!points) return null;
    return points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`)
      .join(' ');
  });

  protected readonly sparklineArea = computed(() => {
    const path = this.sparklinePath();
    if (!path) return null;
    return `${path} L100,32 L0,32 Z`;
  });
}
