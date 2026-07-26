import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';

import { ToastStore } from '../../core/state/toast.store';
import { cx } from './types';

/** I toni dello store (`error`) mappati sui token del tema (`danger`). */
export type UiToastTone = 'success' | 'error' | 'warning' | 'info' | 'neutral';

const ACCENT: Record<UiToastTone, string> = {
  success: 'bg-success',
  error: 'bg-danger',
  warning: 'bg-warning',
  info: 'bg-info',
  neutral: 'bg-muted',
};

const ICON_COLOR: Record<UiToastTone, string> = {
  success: 'text-success',
  error: 'text-danger',
  warning: 'text-warning',
  info: 'text-info',
  neutral: 'text-muted',
};

/**
 * Singola notifica. Non si auto-chiude da sola: il tempo lo gestisce il
 * `ToastStore`, così la logica sta in un posto solo.
 */
@Component({
  selector: 'ui-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-xl border border-subtle bg-surface-raised py-3 pr-2 pl-4 shadow-lg motion-safe:animate-slide-up',
    '[attr.role]': "tone() === 'error' ? 'alert' : 'status'",
  },
  template: `
    <span [class]="accentClasses()" aria-hidden="true"></span>

    <span [class]="iconClasses()" aria-hidden="true">
      @switch (tone()) {
        @case ('success') {
          <svg class="size-5" viewBox="0 0 20 20" fill="currentColor">
            <path
              fill-rule="evenodd"
              d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm3.7 6.2-4.4 4.4a.9.9 0 0 1-1.3 0L6.3 10.9a.9.9 0 0 1 1.3-1.3l1.1 1.1 3.7-3.8a.9.9 0 0 1 1.3 1.3Z"
              clip-rule="evenodd"
            />
          </svg>
        }
        @case ('error') {
          <svg class="size-5" viewBox="0 0 20 20" fill="currentColor">
            <path
              fill-rule="evenodd"
              d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm.9 4v5h-1.8V6h1.8Zm0 6.4v1.8H9.1v-1.8h1.8Z"
              clip-rule="evenodd"
            />
          </svg>
        }
        @case ('warning') {
          <svg class="size-5" viewBox="0 0 20 20" fill="currentColor">
            <path
              fill-rule="evenodd"
              d="M9.1 2.6a1 1 0 0 1 1.8 0l7 12.4a1 1 0 0 1-.9 1.5H3a1 1 0 0 1-.9-1.5l7-12.4Zm1.8 4.2H9.1v5h1.8v-5Zm0 6.4H9.1V15h1.8v-1.8Z"
              clip-rule="evenodd"
            />
          </svg>
        }
        @default {
          <svg class="size-5" viewBox="0 0 20 20" fill="currentColor">
            <path
              fill-rule="evenodd"
              d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm.9 3.8V7.6H9.1V5.8h1.8Zm0 3.2v5.2H9.1V9h1.8Z"
              clip-rule="evenodd"
            />
          </svg>
        }
      }
    </span>

    <span class="min-w-0 flex-1 py-0.5">
      @if (title()) {
        <span class="block text-sm font-semibold text-strong">{{ title() }}</span>
      }
      @if (message()) {
        <span class="mt-0.5 block text-sm text-muted">{{ message() }}</span>
      }
    </span>

    @if (dismissible()) {
      <button
        type="button"
        class="grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-sunken hover:text-strong focus-ring motion-reduce:transition-none"
        aria-label="Chiudi la notifica"
        (click)="dismissed.emit()"
      >
        <svg
          class="size-4"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="m4 4 8 8M12 4l-8 8" />
        </svg>
      </button>
    }
  `,
})
export class UiToast {
  readonly tone = input<UiToastTone>('info');
  readonly title = input<string | null>(null);
  readonly message = input<string | null>(null);
  readonly dismissible = input(true, { transform: booleanAttribute });

  readonly dismissed = output<void>();

  protected readonly accentClasses = computed(() =>
    cx('absolute inset-y-0 left-0 w-1', ACCENT[this.tone()]),
  );

  protected readonly iconClasses = computed(() => cx('mt-0.5 shrink-0', ICON_COLOR[this.tone()]));
}

/**
 * Contenitore delle notifiche: si mette una volta sola nel layout radice.
 * È una regione `aria-live="polite"`, quindi gli screen reader leggono i toast
 * senza interrompere ciò che l'utente sta facendo (gli errori usano `role=alert`
 * sul singolo toast e vengono annunciati subito).
 *
 * Su mobile i toast stanno in basso (vicino al pollice, lontano dal notch), da
 * `sm` in su in alto a destra.
 */
@Component({
  selector: 'ui-toast-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiToast],
  host: {
    class:
      'pointer-events-none fixed inset-x-0 bottom-0 z-60 flex flex-col-reverse gap-2 p-4 sm:inset-x-auto sm:top-0 sm:right-0 sm:bottom-auto sm:w-96 sm:flex-col sm:p-6',
    role: 'region',
    'aria-live': 'polite',
    'aria-label': 'Notifiche',
  },
  template: `
    @for (toast of toasts(); track toast.id) {
      <ui-toast
        [tone]="toast.tone"
        [title]="toast.title"
        [message]="toast.message ?? null"
        (dismissed)="store.dismiss(toast.id)"
      />
    }
  `,
})
export class UiToastHost {
  protected readonly store = inject(ToastStore);
  protected readonly toasts = this.store.toasts;
}
