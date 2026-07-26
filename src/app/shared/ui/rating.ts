import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  numberAttribute,
} from '@angular/core';

import { cx, UiSize } from './types';

const STAR: Record<UiSize, string> = {
  sm: 'size-3.5',
  md: 'size-4',
  lg: 'size-5',
};

/**
 * Stelle di valutazione. In sola lettura (default) mostra le mezze stelle con
 * un ritaglio in percentuale ed è un unico elemento con `aria-label`: chi ascolta
 * sente «4,3 stelle su 5», non cinque icone.
 *
 * Interattivo (`[readonly]="false"`) diventa un `radiogroup` di stelle intere,
 * navigabile da tastiera.
 *
 * ```html
 * <ui-rating [value]="4.3" [count]="128" />
 * <ui-rating [(value)]="myVote" [readonly]="false" />
 * ```
 */
@Component({
  selector: 'ui-rating',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2' },
  template: `
    @if (readonly()) {
      <span class="inline-flex items-center gap-0.5" role="img" [attr.aria-label]="ariaSummary()">
        @for (star of stars(); track $index) {
          <span class="relative inline-block" aria-hidden="true">
            <svg [class]="emptyStarClasses()" viewBox="0 0 20 20" fill="currentColor">
              <path
                d="M10 1.8l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L2.2 7.5l5.4-.8L10 1.8Z"
              />
            </svg>
            <span class="absolute inset-y-0 left-0 overflow-hidden" [style.width.%]="fill($index)">
              <svg [class]="fullStarClasses()" viewBox="0 0 20 20" fill="currentColor">
                <path
                  d="M10 1.8l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L2.2 7.5l5.4-.8L10 1.8Z"
                />
              </svg>
            </span>
          </span>
        }
      </span>
    } @else {
      <span class="inline-flex items-center gap-0.5" role="radiogroup" [attr.aria-label]="label()">
        @for (star of stars(); track $index) {
          <button
            type="button"
            role="radio"
            [class]="interactiveClasses()"
            [attr.aria-checked]="$index + 1 === checkedIndex()"
            [attr.aria-label]="$index + 1 + ' su ' + max()"
            [attr.tabindex]="$index + 1 === selectedIndex() ? 0 : -1"
            (click)="select($index + 1)"
            (keydown)="onKeydown($event)"
          >
            <svg
              [class]="$index < value() ? fullStarClasses() : emptyStarClasses()"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                d="M10 1.8l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L2.2 7.5l5.4-.8L10 1.8Z"
              />
            </svg>
          </button>
        }
      </span>
    }

    @if (count() !== null) {
      <span class="text-xs text-muted tabular">({{ count() }})</span>
    }
  `,
})
export class UiRating {
  readonly value = model<number>(0);
  readonly max = input(5, { transform: numberAttribute });
  readonly readonly = input(true, { transform: booleanAttribute });
  readonly size = input<UiSize>('md');
  /** Numero di recensioni mostrato accanto alle stelle. */
  readonly count = input<number | null>(null);
  readonly label = input('Valutazione');

  protected readonly stars = computed(() => Array.from({ length: Math.max(1, this.max()) }));

  /** Stella selezionata (0 = nessun voto): guida `aria-checked`. */
  protected readonly checkedIndex = computed(() => Math.round(this.value()));

  /** Stella che riceve il focus col Tab: sempre almeno la prima. */
  protected readonly selectedIndex = computed(() => Math.max(1, this.checkedIndex()));

  protected readonly ariaSummary = computed(() => {
    const formatted = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(
      this.value(),
    );
    const reviews = this.count();
    const base = `${formatted} stelle su ${this.max()}`;
    return reviews === null ? base : `${base}, ${reviews} recensioni`;
  });

  protected readonly emptyStarClasses = computed(() => cx(STAR[this.size()], 'text-subtle'));

  protected readonly fullStarClasses = computed(() => cx(STAR[this.size()], 'text-warning'));

  protected readonly interactiveClasses = computed(() =>
    cx(
      'grid size-11 place-items-center rounded-md transition-transform duration-150 ease-out',
      'hover:scale-110 focus-ring motion-reduce:transition-none motion-reduce:hover:scale-100',
    ),
  );

  /** Percentuale di riempimento della stella `index` (mezze stelle in lettura). */
  protected fill(index: number): number {
    const remaining = this.value() - index;
    if (remaining >= 1) return 100;
    if (remaining <= 0) return 0;
    return remaining >= 0.75 ? 100 : remaining >= 0.25 ? 50 : 0;
  }

  protected select(value: number): void {
    if (this.readonly()) return;
    this.value.set(value);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = this.selectedIndex();
    let next = current;
    if (event.key === 'ArrowRight') next = Math.min(this.max(), current + 1);
    else if (event.key === 'ArrowLeft') next = Math.max(1, current - 1);
    else if (event.key === 'Home') next = 1;
    else next = this.max();
    this.value.set(next);

    const button = event.currentTarget as HTMLElement;
    const group = button.parentElement;
    const buttons = group ? Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]')) : [];
    buttons[next - 1]?.focus();
  }
}
