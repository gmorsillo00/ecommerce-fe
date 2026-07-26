import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';

import { cx } from './types';

export interface UiTableColumn {
  key: string;
  label: string;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  /** Qualsiasi valore CSS: `12rem`, `10%`, `1fr` non ha senso qui. */
  width?: string;
  /** Nasconde la colonna sotto il breakpoint indicato. */
  hideBelow?: 'sm' | 'md' | 'lg';
}

export interface UiTableSort {
  key: string;
  direction: 'asc' | 'desc';
}

const HIDE: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
};

const ALIGN: Record<'left' | 'center' | 'right', string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

/**
 * Tabella per le viste dense (ordini, prodotti, clienti).
 *
 * L'intestazione arriva da `columns`, le righe sono contenuto proiettato: le
 * celle restano `<tr><td>` normali e la tabella le stila dall'esterno con
 * varianti discendenti, così le feature non ripetono classi su ogni cella.
 *
 * ```html
 * <ui-table [columns]="cols" [(sort)]="sort" [empty]="rows().length === 0" density="compact">
 *   @for (row of rows(); track row.id) {
 *     <tr>
 *       <td>{{ row.number }}</td>
 *       <td class="text-right"><ui-price [cents]="row.total_cents" /></td>
 *     </tr>
 *   }
 * </ui-table>
 * ```
 */
@Component({
  selector: 'ui-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div [class]="scrollClasses()" [style.max-height]="maxHeight()">
      <table [class]="tableClasses()">
        @if (caption()) {
          <caption class="sr-only">
            {{
              caption()
            }}
          </caption>
        }

        <thead class="text-xs font-medium tracking-wide text-muted uppercase">
          <tr>
            @for (column of columns(); track column.key) {
              <th
                scope="col"
                [class]="headCellClasses(column)"
                [style.width]="column.width"
                [attr.aria-sort]="ariaSort(column)"
              >
                @if (column.sortable) {
                  <button
                    type="button"
                    class="group inline-flex items-center gap-1 rounded-sm focus-ring hover:text-strong"
                    (click)="toggleSort(column.key)"
                  >
                    {{ column.label }}
                    <svg
                      [class]="sortIconClasses(column.key)"
                      viewBox="0 0 12 12"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      aria-hidden="true"
                    >
                      <path d="M6 2.5v7M3.5 7 6 9.5 8.5 7" />
                    </svg>
                  </button>
                } @else {
                  {{ column.label }}
                }
              </th>
            }
          </tr>
        </thead>

        <tbody>
          <ng-content />

          @if (loading()) {
            @for (row of skeletonRows(); track $index) {
              <tr aria-hidden="true">
                @for (column of columns(); track column.key) {
                  <td [class]="cellHideClasses(column)">
                    <span class="block h-3.5 w-full max-w-40 rounded-md bg-surface-sunken"></span>
                  </td>
                }
              </tr>
            }
          } @else if (empty()) {
            <tr>
              <td [attr.colspan]="columns().length" class="py-12 text-center">
                <p class="text-sm font-medium text-strong">{{ emptyTitle() }}</p>
                @if (emptyMessage()) {
                  <p class="mt-1 text-sm text-muted">{{ emptyMessage() }}</p>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class UiTable {
  readonly columns = input<readonly UiTableColumn[]>([]);
  /** Ordinamento corrente; two-way: `[(sort)]="sort"`. */
  readonly sort = model<UiTableSort | null>(null);
  readonly density = input<'comfortable' | 'compact'>('comfortable');
  readonly empty = input(false, { transform: booleanAttribute });
  readonly emptyTitle = input('Nessun risultato');
  readonly emptyMessage = input<string | null>(null);
  readonly loading = input(false, { transform: booleanAttribute });
  /** Intestazione che resta visibile durante lo scroll. */
  readonly stickyHeader = input(true, { transform: booleanAttribute });
  /** Altezza massima dell'area scrollabile (`32rem`): abilita lo sticky reale. */
  readonly maxHeight = input<string | null>(null);
  /** Descrizione per screen reader. */
  readonly caption = input<string | null>(null);

  protected readonly skeletonRows = computed(() => Array.from({ length: 5 }));

  protected readonly scrollClasses = computed(() =>
    cx(
      'w-full overflow-x-auto rounded-xl border border-subtle bg-surface-raised',
      this.maxHeight() ? 'overflow-y-auto' : '',
    ),
  );

  protected readonly tableClasses = computed(() => {
    const compact = this.density() === 'compact';
    return cx(
      'w-full border-collapse text-sm',
      // celle: padding e allineamento verticale
      compact ? '[&_td]:px-3 [&_td]:py-2' : '[&_td]:px-4 [&_td]:py-3',
      compact ? '[&_th]:px-3 [&_th]:py-2' : '[&_th]:px-4 [&_th]:py-2.5',
      '[&_td]:align-middle [&_td]:text-default',
      // righe: hairline fra le righe e hover discreto
      '[&_tbody_tr]:border-t [&_tbody_tr]:border-subtle',
      '[&_tbody_tr:hover]:bg-surface-sunken/70',
      '[&_tbody_tr]:transition-colors [&_tbody_tr]:duration-150',
    );
  });

  protected headCellClasses(column: UiTableColumn): string {
    // Lo sticky va sulle celle, non sul `thead`: è il comportamento supportato
    // in modo uniforme dai browser.
    return cx(
      'border-b border-subtle bg-surface-raised font-medium whitespace-nowrap',
      this.stickyHeader() ? 'sticky top-0 z-10' : '',
      ALIGN[column.align ?? 'left'],
      column.hideBelow ? HIDE[column.hideBelow] : '',
    );
  }

  protected cellHideClasses(column: UiTableColumn): string {
    return column.hideBelow ? HIDE[column.hideBelow] : '';
  }

  protected ariaSort(column: UiTableColumn): string | null {
    if (!column.sortable) return null;
    const sort = this.sort();
    if (!sort || sort.key !== column.key) return 'none';
    return sort.direction === 'asc' ? 'ascending' : 'descending';
  }

  protected sortIconClasses(key: string): string {
    const sort = this.sort();
    const active = sort?.key === key;
    return cx(
      'size-3 transition-[transform,opacity] duration-150 motion-reduce:transition-none',
      active ? 'opacity-100' : 'opacity-0 group-hover:opacity-50',
      active && sort?.direction === 'asc' ? 'rotate-180' : '',
    );
  }

  protected toggleSort(key: string): void {
    const current = this.sort();
    if (current?.key === key) {
      this.sort.set({ key, direction: current.direction === 'asc' ? 'desc' : 'asc' });
    } else {
      this.sort.set({ key, direction: 'asc' });
    }
  }
}
