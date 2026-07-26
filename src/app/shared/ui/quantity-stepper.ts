import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  numberAttribute,
  output,
} from '@angular/core';

import { cx, UiSize } from './types';

const BOX: Record<UiSize, string> = {
  sm: 'h-9',
  md: 'h-11',
  lg: 'h-12',
};

const BUTTON: Record<UiSize, string> = {
  sm: 'size-9 touch-target',
  md: 'size-11',
  lg: 'size-12',
};

/**
 * Selettore di quantità. I bottoni si disabilitano ai limiti (nessun click che
 * non fa niente) e il campo resta un `input[type=number]`, così sul telefono
 * compare il tastierino.
 *
 * La quantità corrente è annunciata da una regione `aria-live`: chi usa uno
 * screen reader e premette «+» sente il nuovo valore anche restando sul bottone.
 *
 * ```html
 * <ui-quantity-stepper [(value)]="qty" [max]="variant.available_qty" (changed)="update($event)" />
 * ```
 */
@Component({
  selector: 'ui-quantity-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex',
    role: 'group',
  },
  template: `
    <div [class]="wrapperClasses()">
      <button
        type="button"
        [class]="buttonClasses()"
        [disabled]="disabled() || value() <= min()"
        [attr.aria-label]="'Diminuisci la quantità, ora ' + value()"
        (click)="step(-1)"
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
          <path d="M3.5 8h9" />
        </svg>
      </button>

      <input
        type="number"
        [class]="inputClasses()"
        [value]="value()"
        [min]="min()"
        [max]="max()"
        [step]="stepSize()"
        [disabled]="disabled()"
        [attr.aria-label]="label()"
        (input)="onInput($event)"
        (blur)="onBlur($event)"
      />

      <button
        type="button"
        [class]="buttonClasses()"
        [disabled]="disabled() || value() >= max()"
        [attr.aria-label]="'Aumenta la quantità, ora ' + value()"
        (click)="step(1)"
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
          <path d="M8 3.5v9M3.5 8h9" />
        </svg>
      </button>
    </div>

    <span class="sr-only" aria-live="polite">{{ label() }}: {{ value() }}</span>
  `,
})
export class UiQuantityStepper {
  readonly value = model<number>(1);
  readonly min = input(1, { transform: numberAttribute });
  readonly max = input(99, { transform: numberAttribute });
  readonly stepSize = input(1, { transform: numberAttribute, alias: 'step' });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly size = input<UiSize>('md');
  readonly label = input('Quantità');

  /** Emesso solo dopo un cambio effettivo (utile per la chiamata al carrello). */
  readonly changed = output<number>();

  protected readonly wrapperClasses = computed(() =>
    cx(
      'inline-flex items-center overflow-hidden rounded-lg border border-input bg-surface-raised shadow-xs',
      BOX[this.size()],
      this.disabled() ? 'opacity-60' : '',
    ),
  );

  protected readonly buttonClasses = computed(() =>
    cx(
      'grid shrink-0 place-items-center text-default transition-colors duration-150 ease-out',
      'hover:bg-surface-sunken hover:text-strong focus-ring',
      'disabled:pointer-events-none disabled:text-muted disabled:opacity-50',
      'motion-reduce:transition-none',
      BUTTON[this.size()],
    ),
  );

  protected readonly inputClasses = computed(() =>
    cx(
      'no-spinner h-full w-10 border-x border-subtle bg-transparent text-center text-sm font-medium text-strong',
      'focus-ring',
      this.size() === 'lg' ? 'w-12 text-base' : '',
    ),
  );

  protected step(direction: number): void {
    this.commit(this.value() + direction * this.stepSize());
  }

  protected onInput(event: Event): void {
    const raw = Number.parseInt((event.target as HTMLInputElement).value, 10);
    if (Number.isNaN(raw)) return;
    this.commit(raw);
  }

  /** Al blur si riallinea il campo: se l'utente ha svuotato o sforato, si corregge. */
  protected onBlur(event: Event): void {
    const element = event.target as HTMLInputElement;
    const raw = Number.parseInt(element.value, 10);
    const next = Number.isNaN(raw) ? this.value() : this.clamp(raw);
    element.value = String(next);
    this.commit(next);
  }

  private clamp(value: number): number {
    return Math.min(Math.max(value, this.min()), this.max());
  }

  private commit(value: number): void {
    const next = this.clamp(value);
    if (next === this.value()) return;
    this.value.set(next);
    this.changed.emit(next);
  }
}
