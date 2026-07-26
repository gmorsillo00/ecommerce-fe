/**
 * Interruttore del tema: chiaro → scuro → sistema.
 *
 * Tre stati e non due: “segui il sistema” è un'impostazione che gli utenti si aspettano, e
 * senza di essa chi cambia tema al tramonto resta col tema sbagliato. L'icona mostra lo
 * stato **attuale**, l'`aria-label` annuncia dove porta il click.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { THEME_LABELS, ThemeStore, type ThemeMode } from '../state/theme.store';

const NEXT_LABEL: Record<ThemeMode, string> = {
  light: 'scuro',
  dark: 'automatico',
  system: 'chiaro',
};

@Component({
  selector: 'app-theme-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <button
      type="button"
      class="inline-flex size-10 items-center justify-center rounded-full border border-subtle text-muted transition hover:bg-surface-sunken hover:text-strong focus-ring"
      [attr.aria-label]="ariaLabel()"
      [title]="ariaLabel()"
      (click)="theme.cycle()"
    >
      @switch (theme.mode()) {
        @case ('light') {
          <!-- sole -->
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="size-5" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path
              stroke-linecap="round"
              d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"
            />
          </svg>
        }
        @case ('dark') {
          <!-- luna -->
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="size-5" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
          </svg>
        }
        @default {
          <!-- schermo: segui il sistema -->
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="size-5" aria-hidden="true">
            <rect x="3" y="4" width="18" height="12" rx="2" />
            <path stroke-linecap="round" d="M8 20h8m-4-4v4" />
          </svg>
        }
      }
    </button>
  `,
})
export class ThemeToggle {
  protected readonly theme = inject(ThemeStore);

  protected readonly ariaLabel = computed(
    () => `Tema ${THEME_LABELS[this.theme.mode()].toLowerCase()}. Passa al tema ${NEXT_LABEL[this.theme.mode()]}`,
  );
}
