import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  numberAttribute,
} from '@angular/core';

import { cx } from './types';

export type UiSkeletonVariant = 'text' | 'rect' | 'circle';

/** Riflesso che scorre: il `after` è decorativo, l'elemento è aria-hidden. */
const SHIMMER =
  'relative block overflow-hidden bg-surface-sunken ' +
  "after:absolute after:inset-0 after:-translate-x-full after:content-[''] " +
  'after:bg-linear-to-r after:from-transparent after:via-shimmer after:to-transparent ' +
  'motion-safe:after:animate-shimmer';

/**
 * Segnaposto di caricamento. Si usa al posto degli spinner a tutta pagina:
 * mantiene il layout stabile e mostra già la forma del contenuto in arrivo.
 *
 * ```html
 * <ui-skeleton variant="rect" height="18rem" class="rounded-xl" />
 * <ui-skeleton [lines]="3" />
 * ```
 */
@Component({
  selector: 'ui-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
    'aria-hidden': 'true',
  },
  template: `
    @if (variant() === 'text') {
      <span class="flex flex-col gap-2">
        @for (line of lines_(); track $index) {
          <span [class]="lineClasses()" [style.width]="lineWidth($index)"></span>
        }
      </span>
    } @else {
      <span [class]="boxClasses()" [style.width]="width()" [style.height]="height()"></span>
    }
  `,
})
export class UiSkeleton {
  readonly variant = input<UiSkeletonVariant>('text');
  /** Numero di righe quando `variant="text"`. L'ultima è più corta, come un paragrafo vero. */
  readonly lines = input(1, { transform: numberAttribute });
  /** Qualsiasi valore CSS (`100%`, `18rem`, `240px`). */
  readonly width = input<string | null>(null);
  readonly height = input<string | null>(null);

  protected readonly lines_ = computed(() => Array.from({ length: Math.max(1, this.lines()) }));

  protected readonly lineClasses = computed(() => cx(SHIMMER, 'h-3.5 rounded-md'));

  protected readonly boxClasses = computed(() =>
    cx(
      SHIMMER,
      this.variant() === 'circle' ? 'aspect-square rounded-full' : 'rounded-xl',
      this.height() ? '' : 'h-full min-h-4',
      this.width() ? '' : 'w-full',
    ),
  );

  protected lineWidth(index: number): string {
    const total = Math.max(1, this.lines());
    if (this.width()) return this.width() as string;
    return index === total - 1 && total > 1 ? '62%' : '100%';
  }
}
