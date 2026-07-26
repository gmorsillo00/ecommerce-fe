import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

import { UiOverlayBase } from './overlay';
import { cx, uiId } from './types';

const WIDTH = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-2xl',
} as const;

/**
 * Dialog modale: `aria-modal`, focus trap, Escape e click sul backdrop, focus
 * che torna a chi l'ha aperto. Su schermo piccolo entra dal basso come un foglio
 * (è il gesto che le mani si aspettano lì), da `sm` in su si centra.
 *
 * Un elemento con `data-autofocus` riceve il focus all'apertura.
 *
 * ```html
 * <ui-dialog [(open)]="confirmOpen" title="Annullare l'ordine?" size="sm">
 *   <p>L'operazione non è reversibile.</p>
 *   <div slot="footer" class="flex justify-end gap-2">
 *     <ui-button variant="ghost" (click)="confirmOpen.set(false)">Annulla</ui-button>
 *     <ui-button variant="danger" data-autofocus (click)="cancel()">Sì, annulla</ui-button>
 *   </div>
 * </ui-dialog>
 * ```
 */
@Component({
  selector: 'ui-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
        <div
          class="absolute inset-0 bg-overlay motion-safe:animate-fade-in"
          (click)="onBackdrop()"
          aria-hidden="true"
        ></div>

        <div
          #panel
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          [attr.aria-labelledby]="title() ? titleId : null"
          [attr.aria-label]="title() ? null : ariaLabel()"
          [class]="panelClasses()"
          (keydown)="onKeydown($event)"
        >
          @if (title() || dismissible()) {
            <header class="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
              <div class="min-w-0">
                @if (title()) {
                  <h2 [id]="titleId" class="text-lg font-semibold text-strong">{{ title() }}</h2>
                }
                @if (description()) {
                  <p class="mt-1 text-sm text-muted">{{ description() }}</p>
                }
              </div>
              @if (dismissible()) {
                <button
                  type="button"
                  class="-mt-1 -mr-1 grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-sunken hover:text-strong focus-ring motion-reduce:transition-none"
                  aria-label="Chiudi"
                  (click)="close()"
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
            </header>
          }

          <div class="min-h-0 flex-1 overflow-y-auto px-5 pb-5 text-sm text-default">
            <ng-content />
          </div>

          <footer class="border-t border-subtle px-5 py-4 empty:hidden">
            <ng-content select="[slot=footer]" />
          </footer>
        </div>
      </div>
    }
  `,
})
export class UiDialog extends UiOverlayBase {
  readonly title = input<string | null>(null);
  readonly description = input<string | null>(null);
  readonly size = input<keyof typeof WIDTH>('md');
  /** Mostra la X e consente la chiusura dall'intestazione. */
  readonly dismissible = input(true, { transform: booleanAttribute });
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });

  protected readonly titleId = uiId('dialog-title');

  protected readonly panelClasses = computed(() =>
    cx(
      'relative z-10 flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-subtle',
      'bg-surface-raised shadow-xl outline-none sm:rounded-2xl',
      'motion-safe:animate-slide-up sm:motion-safe:animate-scale-in',
      WIDTH[this.size()],
    ),
  );
}
