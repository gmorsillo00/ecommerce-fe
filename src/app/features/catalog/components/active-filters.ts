/**
 * Riepilogo dei filtri attivi, ognuno rimovibile singolarmente.
 *
 * Serve a un motivo preciso: chi arriva da un link condiviso o dal tasto indietro deve
 * capire in due secondi **perché** vede solo otto prodotti su ventinove, e poterlo disfare
 * senza aprire il pannello.
 */
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { CatalogFilterChip, CatalogFilterKind } from '../catalog.store';

@Component({
  selector: 'app-active-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (chips().length) {
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs text-muted">Filtri attivi:</span>

        @for (chip of chips(); track chip.kind) {
          <span
            class="inline-flex items-center gap-1 rounded-full border border-subtle bg-surface-sunken py-1 pr-1 pl-3 text-xs font-medium text-strong"
          >
            {{ chip.label }}
            <button
              type="button"
              class="grid size-6 place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-raised hover:text-strong focus-ring motion-reduce:transition-none"
              [attr.aria-label]="'Rimuovi il filtro ' + chip.label"
              (click)="removed.emit(chip.kind)"
            >
              <svg
                class="size-3"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="m4 4 8 8M12 4l-8 8" />
              </svg>
            </button>
          </span>
        }

        @if (chips().length > 1) {
          <button
            type="button"
            class="rounded-full px-2 py-1 text-xs font-medium text-brand underline decoration-1 underline-offset-2 transition-colors duration-150 hover:text-brand-hover focus-ring motion-reduce:transition-none"
            (click)="cleared.emit()"
          >
            Azzera tutto
          </button>
        }
      </div>
    }
  `,
})
export class ActiveFilters {
  readonly chips = input<readonly CatalogFilterChip[]>([]);

  readonly removed = output<CatalogFilterKind>();
  readonly cleared = output<void>();
}
