import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  model,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

import { cx, uiId } from './types';

/**
 * Checkbox: input nativo reso invisibile (`peer`) con la casella disegnata
 * accanto. In questo modo focus, tastiera e stato indeterminato restano quelli
 * del browser, e con essi il supporto degli screen reader.
 *
 * L'area cliccabile è l'intera label, alta almeno 44px.
 *
 * ```html
 * <ui-checkbox label="Fattura aziendale" hint="Serve la partita IVA" [(checked)]="business" />
 * ```
 */
@Component({
  selector: 'ui-checkbox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiCheckbox), multi: true },
  ],
  host: { class: 'block' },
  template: `
    <label [class]="rowClasses()" [attr.for]="id()">
      <input
        type="checkbox"
        class="peer sr-only"
        [id]="id()"
        [checked]="checked()"
        [indeterminate]="indeterminate()"
        [disabled]="isDisabled()"
        [required]="required()"
        [attr.name]="name()"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
        (change)="onToggle($event)"
        (blur)="onTouched()"
      />

      <span [class]="boxClasses()" aria-hidden="true">
        @if (indeterminate()) {
          <svg
            class="size-3"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M2.5 6h7" stroke-linecap="round" />
          </svg>
        } @else {
          <svg
            class="size-3 scale-0 transition-transform duration-150 ease-out motion-reduce:transition-none"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="m2 6.5 2.5 2.5L10 3.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        }
      </span>

      <span class="min-w-0 flex-1 py-2.5">
        @if (label()) {
          <span class="block text-sm font-medium text-strong">{{ label() }}</span>
        }
        <ng-content />
        @if (error()) {
          <span
            [id]="id() + '-error'"
            class="mt-0.5 block text-xs font-medium text-danger"
            role="alert"
          >
            {{ error() }}
          </span>
        } @else if (hint()) {
          <span [id]="id() + '-hint'" class="mt-0.5 block text-xs text-muted">{{ hint() }}</span>
        }
      </span>
    </label>
  `,
})
export class UiCheckbox implements ControlValueAccessor {
  readonly id = input<string>(uiId('checkbox'));
  readonly label = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly name = input<string | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly indeterminate = input(false, { transform: booleanAttribute });

  readonly checked = model<boolean>(false);

  private readonly formDisabled = signal(false);
  private onChangeFn: (value: boolean) => void = () => undefined;
  private onTouchedFn: () => void = () => undefined;

  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());

  protected readonly describedBy = computed(() => {
    if (this.error()) return `${this.id()}-error`;
    if (this.hint()) return `${this.id()}-hint`;
    return null;
  });

  protected readonly rowClasses = computed(() =>
    cx(
      'flex min-h-11 cursor-pointer items-start gap-3 select-none',
      this.isDisabled() ? 'cursor-not-allowed opacity-60' : '',
    ),
  );

  protected readonly boxClasses = computed(() =>
    cx(
      'mt-2.5 grid size-5 shrink-0 place-items-center rounded-md border bg-surface-raised text-on-brand',
      'transition-[background-color,border-color] duration-150 ease-out motion-reduce:transition-none',
      'peer-checked:border-brand peer-checked:bg-brand peer-indeterminate:border-brand peer-indeterminate:bg-brand',
      'peer-checked:[&>svg]:scale-100',
      'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
      this.error() ? 'border-danger' : 'border-input',
    ),
  );

  protected onToggle(event: Event): void {
    const next = (event.target as HTMLInputElement).checked;
    this.checked.set(next);
    this.onChangeFn(next);
  }

  protected onTouched(): void {
    this.onTouchedFn();
  }

  // ---- ControlValueAccessor ------------------------------------------------
  writeValue(value: boolean | null): void {
    this.checked.set(value === true);
  }

  registerOnChange(fn: (value: boolean) => void): void {
    this.onChangeFn = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedFn = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }
}
