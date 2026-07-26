import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

import { UiOverlayBase } from './overlay';
import { cx, uiId } from './types';

export type UiDrawerSide = 'right' | 'left' | 'bottom';

const WIDTH = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
} as const;

/**
 * Pannello laterale. È il posto giusto per il carrello: l'utente non perde la
 * pagina in cui stava comprando (una pagina carrello interrompe l'acquisto).
 * Stessa accessibilità del dialog: `aria-modal`, focus trap, Escape, backdrop.
 *
 * ```html
 * <ui-drawer [(open)]="cart.isOpen" title="Il tuo carrello" side="right">
 *   …righe…
 *   <div slot="footer">…totale e CTA…</div>
 * </ui-drawer>
 * ```
 */
@Component({
  selector: 'ui-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div [class]="wrapperClasses()">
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
          <header
            class="flex items-center justify-between gap-4 border-b border-subtle px-4 py-3 sm:px-5"
          >
            <div class="min-w-0">
              @if (title()) {
                <h2 [id]="titleId" class="truncate text-base font-semibold text-strong">
                  {{ title() }}
                </h2>
              }
              @if (subtitle()) {
                <p class="truncate text-xs text-muted">{{ subtitle() }}</p>
              }
            </div>
            @if (dismissible()) {
              <button
                type="button"
                class="grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-sunken hover:text-strong focus-ring motion-reduce:transition-none"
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

          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            <ng-content />
          </div>

          <footer class="border-t border-subtle bg-surface-raised px-4 py-4 sm:px-5 empty:hidden">
            <ng-content select="[slot=footer]" />
          </footer>
        </div>
      </div>
    }
  `,
})
export class UiDrawer extends UiOverlayBase {
  readonly title = input<string | null>(null);
  readonly subtitle = input<string | null>(null);
  readonly side = input<UiDrawerSide>('right');
  readonly size = input<keyof typeof WIDTH>('md');
  readonly dismissible = input(true, { transform: booleanAttribute });
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });

  protected readonly titleId = uiId('drawer-title');

  protected readonly wrapperClasses = computed(() => {
    const side = this.side();
    return cx(
      'fixed inset-0 z-50 flex',
      side === 'right' ? 'justify-end' : side === 'left' ? 'justify-start' : 'items-end',
    );
  });

  protected readonly panelClasses = computed(() => {
    const side = this.side();
    const animation =
      side === 'right'
        ? 'motion-safe:animate-slide-in-right'
        : side === 'left'
          ? 'motion-safe:animate-slide-in-left'
          : 'motion-safe:animate-slide-up';
    return cx(
      'relative z-10 flex w-full flex-col border-subtle bg-surface-raised shadow-xl outline-none',
      side === 'bottom' ? 'max-h-[88dvh] rounded-t-2xl border-t' : cx('h-full', WIDTH[this.size()]),
      side === 'right' ? 'border-l' : '',
      side === 'left' ? 'border-r' : '',
      animation,
    );
  });
}
