import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

import { UiField, uiControlClasses, uiDescribedBy } from './field';
import { uiId, UiSize } from './types';

export interface UiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/**
 * Select nativa: sul telefono apre il picker di sistema, che è sempre migliore
 * di una lista custom. La freccia è disegnata a parte (`appearance-none`).
 *
 * ```html
 * <ui-select label="Ordina per" [options]="sortOptions" [(value)]="sort" />
 * ```
 * Le `<option>` possono anche essere proiettate come contenuto.
 */
@Component({
  selector: 'ui-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiField],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiSelect), multi: true }],
  host: { class: 'block' },
  template: `
    <ui-field
      [label]="label()"
      [hint]="hint()"
      [error]="error()"
      [required]="required()"
      [forId]="id()"
      [labelHidden]="labelHidden()"
    >
      <div class="relative">
        <select
          [id]="id()"
          [class]="classes()"
          [value]="value()"
          [disabled]="isDisabled()"
          [required]="required()"
          [attr.name]="name()"
          [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-describedby]="describedBy()"
          (change)="onChange($event)"
          (blur)="onBlur()"
        >
          @if (placeholder()) {
            <option value="" [disabled]="required()" [selected]="value() === ''">
              {{ placeholder() }}
            </option>
          }
          @for (option of options(); track option.value) {
            <option
              [value]="option.value"
              [disabled]="option.disabled ?? false"
              [selected]="option.value === value()"
            >
              {{ option.label }}
            </option>
          }
          <ng-content />
        </select>

        <svg
          class="pointer-events-none absolute inset-y-0 right-3 my-auto size-4 text-muted"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </div>
    </ui-field>
  `,
})
export class UiSelect implements ControlValueAccessor {
  readonly id = input<string>(uiId('select'));
  readonly label = input<string | null>(null);
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  /** Prima opzione vuota (es. «Seleziona una nazione»). */
  readonly placeholder = input<string | null>(null);
  readonly options = input<readonly UiSelectOption[]>([]);
  readonly size = input<UiSize>('md');
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly name = input<string | null>(null);

  readonly value = model<string>('');
  readonly blurred = output<void>();

  private readonly formDisabled = signal(false);
  private onChangeFn: (value: string) => void = () => undefined;
  private onTouchedFn: () => void = () => undefined;

  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());

  protected readonly describedBy = computed(() =>
    uiDescribedBy(this.id(), this.hint(), this.error()),
  );

  protected readonly classes = computed(() =>
    uiControlClasses({
      size: this.size(),
      invalid: this.error() !== null,
      extra: 'cursor-pointer appearance-none pr-10',
    }),
  );

  protected onChange(event: Event): void {
    const next = (event.target as HTMLSelectElement).value;
    this.value.set(next);
    this.onChangeFn(next);
  }

  protected onBlur(): void {
    this.onTouchedFn();
    this.blurred.emit();
  }

  // ---- ControlValueAccessor ------------------------------------------------
  writeValue(value: string | number | null): void {
    this.value.set(value === null || value === undefined ? '' : String(value));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChangeFn = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedFn = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }
}
