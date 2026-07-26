import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  numberAttribute,
} from '@angular/core';

import { cx } from './types';

/**
 * Paginazione. Il `nav` è etichettato e la pagina corrente ha
 * `aria-current="page"`: chi naviga a voce sa dove si trova.
 *
 * ```html
 * <ui-pagination [page]="page()" [total]="total()" [pageSize]="24" (pageChange)="goTo($event)" />
 * ```
 * Oppure two-way: `[(page)]="page"`.
 */
@Component({
  selector: 'ui-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (totalPages() > 1) {
      <nav class="flex items-center justify-between gap-4" aria-label="Paginazione">
        <p class="hidden text-xs text-muted sm:block">
          {{ rangeStart() }}–{{ rangeEnd() }} di {{ total() }}
        </p>

        <ul class="flex items-center gap-1">
          <li>
            <button
              type="button"
              [class]="arrowClasses()"
              [disabled]="page() <= 1"
              aria-label="Pagina precedente"
              (click)="goTo(page() - 1)"
            >
              <svg
                class="size-4"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M10 3 5 8l5 5" />
              </svg>
            </button>
          </li>

          @for (item of items(); track $index) {
            <li>
              @if (item === null) {
                <span class="grid size-11 place-items-center text-sm text-muted" aria-hidden="true"
                  >…</span
                >
              } @else {
                <button
                  type="button"
                  [class]="pageClasses(item)"
                  [attr.aria-current]="item === page() ? 'page' : null"
                  [attr.aria-label]="'Pagina ' + item"
                  (click)="goTo(item)"
                >
                  {{ item }}
                </button>
              }
            </li>
          }

          <li>
            <button
              type="button"
              [class]="arrowClasses()"
              [disabled]="page() >= totalPages()"
              aria-label="Pagina successiva"
              (click)="goTo(page() + 1)"
            >
              <svg
                class="size-4"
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
            </button>
          </li>
        </ul>
      </nav>
    }
  `,
})
export class UiPagination {
  readonly page = model<number>(1);
  readonly total = input(0, { transform: numberAttribute });
  readonly pageSize = input(20, { transform: numberAttribute });
  /** Quante pagine mostrare a destra e a sinistra di quella corrente. */
  readonly siblings = input(1, { transform: numberAttribute });

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.total() / Math.max(1, this.pageSize()))),
  );

  protected readonly rangeStart = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1,
  );

  protected readonly rangeEnd = computed(() =>
    Math.min(this.total(), this.page() * this.pageSize()),
  );

  /** `null` è un'ellissi. Prima e ultima pagina sono sempre raggiungibili. */
  protected readonly items = computed<(number | null)[]>(() => {
    const total = this.totalPages();
    const current = Math.min(Math.max(1, this.page()), total);
    const siblings = Math.max(0, this.siblings());
    const shown = new Set<number>([1, total]);
    for (let p = current - siblings; p <= current + siblings; p++) {
      if (p >= 1 && p <= total) shown.add(p);
    }
    const pages = [...shown].sort((a, b) => a - b);
    const result: (number | null)[] = [];
    let previous = 0;
    for (const p of pages) {
      if (previous && p - previous > 1) result.push(null);
      result.push(p);
      previous = p;
    }
    return result;
  });

  protected readonly arrowClasses = computed(() =>
    cx(
      'grid size-11 place-items-center rounded-lg border border-subtle bg-surface-raised text-default',
      'transition-colors duration-150 ease-out hover:bg-surface-sunken hover:text-strong focus-ring',
      'disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none',
    ),
  );

  protected pageClasses(pageNumber: number): string {
    const active = pageNumber === this.page();
    return cx(
      'grid size-11 place-items-center rounded-lg border text-sm font-medium',
      'transition-colors duration-150 ease-out focus-ring motion-reduce:transition-none',
      active
        ? 'border-brand bg-brand text-on-brand'
        : 'border-subtle bg-surface-raised text-default hover:bg-surface-sunken hover:text-strong',
    );
  }

  protected goTo(pageNumber: number): void {
    const target = Math.min(Math.max(1, pageNumber), this.totalPages());
    if (target !== this.page()) this.page.set(target);
  }
}
