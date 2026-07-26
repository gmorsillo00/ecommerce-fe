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
import { cx, uiId, UiSize } from './types';

/**
 * Campo di testo. Funziona in tre modi, senza differenze visive:
 * - two-way con i signal: `<ui-input [(value)]="email" />`
 * - `ngModel`
 * - reactive forms: `formControlName` / `[formControl]`
 *
 * ```html
 * <ui-input
 *   label="Email"
 *   type="email"
 *   autocomplete="email"
 *   hint="Ti scriviamo solo per l'ordine"
 *   [error]="errors().email"
 *   [(value)]="email"
 * />
 * ```
 */
@Component({
  selector: 'ui-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiField],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiInput), multi: true }],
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
        <span
          class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted"
        >
          <ng-content select="[slot=prefix]" />
        </span>

        <input
          [id]="id()"
          [type]="type()"
          [class]="classes()"
          [value]="value()"
          [placeholder]="placeholder()"
          [disabled]="isDisabled()"
          [readOnly]="readOnly()"
          [required]="required()"
          [attr.name]="name()"
          [attr.autocomplete]="autocomplete()"
          [attr.inputmode]="inputMode()"
          [attr.maxlength]="maxlength()"
          [attr.min]="min()"
          [attr.max]="max()"
          [attr.step]="step()"
          [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-describedby]="describedBy()"
          (input)="onInput($event)"
          (blur)="onBlur()"
        />

        <span class="absolute inset-y-0 right-0 flex items-center pr-3 text-muted">
          <ng-content select="[slot=suffix]" />
        </span>
      </div>
    </ui-field>
  `,
})
export class UiInput implements ControlValueAccessor {
  readonly id = input<string>(uiId('input'));
  readonly type = input<string>('text');
  readonly label = input<string | null>(null);
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly placeholder = input('');
  readonly size = input<UiSize>('md');
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute, alias: 'readonly' });
  readonly name = input<string | null>(null);
  readonly autocomplete = input<string | null>(null);
  readonly inputMode = input<string | null>(null, { alias: 'inputmode' });
  readonly maxlength = input<number | null>(null);
  readonly min = input<string | number | null>(null);
  readonly max = input<string | number | null>(null);
  readonly step = input<string | number | null>(null);
  /** Spazio a sinistra/destra per le icone proiettate (`[slot=prefix]`, `[slot=suffix]`). */
  readonly withPrefix = input(false, { transform: booleanAttribute });
  readonly withSuffix = input(false, { transform: booleanAttribute });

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
      extra: cx(this.withPrefix() ? 'pl-10' : '', this.withSuffix() ? 'pr-10' : ''),
    }),
  );

  protected onInput(event: Event): void {
    const next = (event.target as HTMLInputElement).value;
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
