import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { UiSize } from './types';

const RING: Record<UiSize, string> = {
  sm: 'size-3.5',
  md: 'size-4',
  lg: 'size-5',
};

/**
 * Indicatore di attesa per azioni brevi (bottoni, celle). Per il caricamento di
 * una pagina si usa `ui-skeleton`: comunica la forma del contenuto.
 *
 * Con `prefers-reduced-motion` la rotazione non si ferma (sarebbe un indicatore
 * morto) ma rallenta a 2s.
 */
@Component({
  selector: 'ui-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0 items-center justify-center',
    role: 'status',
  },
  template: `
    <svg
      [class]="classes()"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="2.5" class="opacity-25" />
      <path
        d="M21.5 12A9.5 9.5 0 0 0 12 2.5"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
      />
    </svg>
    <span class="sr-only">{{ label() }}</span>
  `,
})
export class UiSpinner {
  readonly size = input<UiSize>('md');
  /** Testo per gli screen reader. */
  readonly label = input('Caricamento in corso');

  protected readonly classes = computed(
    () => `${RING[this.size()]} animate-spin motion-reduce:[animation-duration:2s]`,
  );
}
