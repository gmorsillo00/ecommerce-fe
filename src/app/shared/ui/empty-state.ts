import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

import { cx } from './types';

/**
 * Stato vuoto: illustrazione, una frase che spiega perché non c'è niente e
 * un'azione per uscirne. Non si lascia mai una lista vuota senza via d'uscita.
 *
 * ```html
 * <ui-empty-state
 *   title="Il carrello è vuoto"
 *   description="Le cose belle iniziano dal catalogo."
 * >
 *   <ui-button slot="action" [link]="['/catalogo']">Scopri il catalogo</ui-button>
 * </ui-empty-state>
 * ```
 * L'icona di default si sostituisce proiettando `[slot=icon]`.
 */
@Component({
  selector: 'ui-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `
    <div [class]="iconWrapClasses()">
      <ng-content select="[slot=icon]">
        <svg
          class="size-7 text-muted"
          viewBox="0 0 28 28"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 9.5 14 4l10 5.5v9L14 24 4 18.5v-9Z" />
          <path d="M4 9.5 14 15l10-5.5M14 15v9" />
        </svg>
      </ng-content>
    </div>

    <h3 class="mt-4 text-base font-semibold text-strong">{{ title() }}</h3>
    @if (description()) {
      <p class="mt-1.5 max-w-prose text-sm text-muted">{{ description() }}</p>
    }

    <div class="mt-5 flex flex-wrap items-center justify-center gap-2 empty:hidden">
      <ng-content select="[slot=action]" />
    </div>

    <ng-content />
  `,
})
export class UiEmptyState {
  readonly title = input('Non c’è ancora nulla qui');
  readonly description = input<string | null>(null);
  /** Versione ridotta per spazi stretti (dentro una card, una colonna). */
  readonly compact = input(false, { transform: booleanAttribute });

  protected readonly classes = computed(() =>
    cx(
      'flex flex-col items-center justify-center rounded-xl border border-dashed border-subtle bg-surface text-center',
      this.compact() ? 'px-4 py-8' : 'px-6 py-14',
    ),
  );

  protected readonly iconWrapClasses = computed(() =>
    cx(
      'grid place-items-center rounded-full border border-subtle bg-surface-sunken',
      this.compact() ? 'size-12' : 'size-14',
    ),
  );
}
