import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

import { cx } from './types';

const PADDING = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-6 sm:p-8',
} as const;

/**
 * Contenitore standard: superficie rialzata, hairline sempre presente (in dark
 * l'ombra non si vede, il bordo sì), raggio `xl`.
 *
 * `interactive` aggiunge il micro-sollevamento al passaggio del mouse: si usa
 * quando l'intera card è un link (card prodotto), non quando contiene più azioni.
 * Con `title` compare l'intestazione separata da una hairline; `[slot=actions]`
 * finisce a destra del titolo.
 *
 * ```html
 * <ui-card title="Riepilogo" subtitle="3 articoli">…</ui-card>
 * <ui-card padding="none" interactive>…</ui-card>
 * ```
 */
@Component({
  selector: 'ui-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `
    @if (hasHeader()) {
      <div [class]="headerClasses()">
        <div class="min-w-0">
          @if (title()) {
            <h3 class="truncate text-base font-semibold text-strong">{{ title() }}</h3>
          }
          @if (subtitle()) {
            <p class="mt-0.5 truncate text-xs text-muted">{{ subtitle() }}</p>
          }
        </div>
        <ng-content select="[slot=actions]" />
      </div>
    }
    <div [class]="bodyClasses()">
      <ng-content />
    </div>
  `,
})
export class UiCard {
  readonly padding = input<keyof typeof PADDING>('md');
  /** Card cliccabile: micro-sollevamento e bordo che si scurisce. */
  readonly interactive = input(false, { transform: booleanAttribute });
  /** Stato selezionato (variante scelta, indirizzo attivo…). */
  readonly selected = input(false, { transform: booleanAttribute });
  readonly title = input<string | null>(null);
  readonly subtitle = input<string | null>(null);

  protected readonly hasHeader = computed(() => this.title() !== null || this.subtitle() !== null);

  protected readonly classes = computed(() =>
    cx(
      'relative block rounded-xl border bg-surface-raised shadow-xs',
      'transition-[border-color,box-shadow,transform] duration-200 ease-out motion-reduce:transition-none',
      this.selected() ? 'border-brand ring-1 ring-brand' : 'border-subtle',
      this.interactive()
        ? 'cursor-pointer hover:-translate-y-0.5 hover:border-input hover:shadow-md motion-reduce:hover:translate-y-0'
        : '',
    ),
  );

  protected readonly headerClasses = computed(() =>
    cx(
      'flex items-start justify-between gap-3 border-b border-subtle',
      this.padding() === 'lg' ? 'px-6 py-4 sm:px-8' : 'px-4 py-3 sm:px-5',
    ),
  );

  protected readonly bodyClasses = computed(() => PADDING[this.padding()]);
}
