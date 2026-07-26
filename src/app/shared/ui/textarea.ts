import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  model,
  numberAttribute,
  output,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

import { UiField, uiControlClasses, uiDescribedBy } from './field';
import { uiId, UiSize } from './types';

/**
 * Area di testo (note dell'ordine, descrizioni prodotto).
 * Con `maxlength` mostra il contatore dei caratteri residui.
 */
@Component({
  selector: 'ui-textarea',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiField],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiTextarea), multi: true },
  ],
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
      <textarea
        [id]="id()"
        [class]="classes()"
        [value]="value()"
        [rows]="rows()"
        [placeholder]="placeholder()"
        [disabled]="isDisabled()"
        [readOnly]="readOnly()"
        [required]="required()"
        [attr.name]="name()"
        [attr.maxlength]="maxlength()"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
        (input)="onInput($event)"
        (blur)="onBlur()"
      ></textarea>

      @if (maxlength() !== null) {
        <p class="mt-1 text-right text-xs text-muted" aria-live="polite">
          {{ remaining() }} caratteri rimanenti
        </p>
      }
    </ui-field>
  `,
})
export class UiTextarea implements ControlValueAccessor {
  readonly id = input<string>(uiId('textarea'));
  readonly label = input<string | null>(null);
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly placeholder = input('');
  readonly size = input<UiSize>('md');
  readonly rows = input(4, { transform: numberAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute, alias: 'readonly' });
  readonly name = input<string | null>(null);
  readonly maxlength = input<number | null>(null);

  readonly value = model<string>('');
  readonly blurred = output<void>();

  private readonly formDisabled = signal(false);
  private onChangeFn: (value: string) => void = () => undefined;
  private onTouchedFn: () => void = () => undefined;

  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());

  protected readonly describedBy = computed(() =>
    uiDescribedBy(this.id(), this.hint(), this.error()),
  );

  protected readonly remaining = computed(() => {
    const max = this.maxlength();
    return max === null ? 0 : Math.max(0, max - this.value().length);
  });

  protected readonly classes = computed(() =>
    uiControlClasses({
      size: this.size(),
      invalid: this.error() !== null,
      multiline: true,
      extra: 'resize-y',
    }),
  );

  protected onInput(event: Event): void {
    const next = (event.target as HTMLTextAreaElement).value;
    this.value.set(next);
    this.onChangeFn(next);
  }

  protected onBlur(): void {
    this.onTouchedFn();
    this.blurred.emit();
  }

  // ---- ControlValueAccessor ------------------------------------------------
  writeValue(value: string | null): void {
    this.value.set(value ?? '');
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
