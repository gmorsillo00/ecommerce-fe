import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';

import { cx } from './types';

export interface UiTab {
  id: string;
  label: string;
  /** Contatore a destra dell'etichetta (es. numero di ordini). */
  count?: number | null;
  disabled?: boolean;
}

/**
 * Tab con `role="tablist"`, tabindex mobile e frecce da tastiera (attivazione
 * automatica: spostare il focus cambia scheda, come previsto da WAI-ARIA per
 * pannelli leggeri).
 *
 * I pannelli restano nella feature, che li mostra in base a `active`:
 * ```html
 * <ui-tabs [tabs]="tabs" [(active)]="active" aria-label="Sezioni dell'ordine" />
 * <div [id]="active() + '-panel'" role="tabpanel" [attr.aria-labelledby]="active() + '-tab'">…</div>
 * ```
 */
@Component({
  selector: 'ui-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      role="tablist"
      [attr.aria-label]="ariaLabel()"
      [class]="listClasses()"
      (keydown)="onKeydown($event)"
    >
      @for (tab of tabs(); track tab.id) {
        <button
          type="button"
          role="tab"
          [id]="tab.id + '-tab'"
          [class]="tabClasses(tab)"
          [attr.aria-selected]="tab.id === active()"
          [attr.aria-controls]="tab.id + '-panel'"
          [attr.tabindex]="tab.id === active() ? 0 : -1"
          [disabled]="tab.disabled ?? false"
          (click)="select(tab)"
        >
          {{ tab.label }}
          @if (tab.count !== null && tab.count !== undefined) {
            <span [class]="countClasses(tab)">{{ tab.count }}</span>
          }
        </button>
      }
    </div>
  `,
})
export class UiTabs {
  readonly tabs = input<readonly UiTab[]>([]);
  readonly active = model<string>('');
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });
  /** Le schede occupano tutta la larghezza in parti uguali (utile su mobile). */
  readonly fullWidth = input(false, { transform: booleanAttribute });

  protected readonly listClasses = computed(() =>
    cx(
      'flex items-stretch gap-1 overflow-x-auto border-b border-subtle no-scrollbar',
      this.fullWidth() ? '[&>button]:flex-1' : '',
    ),
  );

  protected tabClasses(tab: UiTab): string {
    const active = tab.id === this.active();
    return cx(
      'relative -mb-px inline-flex min-h-11 items-center justify-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap',
      'transition-[color,border-color] duration-150 ease-out focus-ring motion-reduce:transition-none',
      active
        ? 'border-brand text-strong'
        : 'border-transparent text-muted hover:border-input hover:text-strong',
      tab.disabled ? 'pointer-events-none opacity-40' : '',
    );
  }

  protected countClasses(tab: UiTab): string {
    return cx(
      'rounded-full px-1.5 py-0.5 text-xs font-semibold',
      tab.id === this.active() ? 'bg-brand-subtle text-brand' : 'bg-surface-sunken text-muted',
    );
  }

  protected select(tab: UiTab): void {
    if (tab.disabled) return;
    if (tab.id !== this.active()) this.active.set(tab.id);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;

    const list = event.currentTarget as HTMLElement;
    const buttons = Array.from(
      list.querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])'),
    );
    if (buttons.length === 0) return;

    const current = buttons.findIndex((button) => button === list.ownerDocument.activeElement);
    const from = current === -1 ? 0 : current;
    let next = from;
    if (event.key === 'ArrowRight') next = (from + 1) % buttons.length;
    else if (event.key === 'ArrowLeft') next = (from - 1 + buttons.length) % buttons.length;
    else if (event.key === 'Home') next = 0;
    else next = buttons.length - 1;

    event.preventDefault();
    const target = buttons[next];
    target.focus();
    target.click();
  }
}
