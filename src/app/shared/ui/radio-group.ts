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

export interface UiRadioOption {
  value: string;
  label: string;
  /** Riga secondaria: prezzo, tempi di consegna, dettagli della scelta. */
  description?: string;
  disabled?: boolean;
}

/**
 * Gruppo di radio nativi dentro un `fieldset` (la `legend` è l'etichetta del
 * gruppo: è ciò che gli screen reader annunciano prima di ogni opzione).
 * Le frecce e la selezione con la barra spaziatrice sono quelle del browser.
 *
 * Con `card` ogni opzione diventa una scheda selezionabile: è il layout usato
 * per i metodi di spedizione e di pagamento.
 *
 * ```html
 * <ui-radio-group
 *   label="Spedizione"
 *   name="shipping"
 *   card
 *   [options]="shippingOptions"
 *   [(value)]="shipping"
 * />
 * ```
 */
@Component({
  selector: 'ui-radio-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiRadioGroup), multi: true },
  ],
  host: { class: 'block' },
  template: `
    <fieldset [attr.aria-invalid]="error() ? 'true' : null" [attr.aria-describedby]="describedBy()">
      @if (label()) {
        <legend
          [class]="
            labelHidden()
              ? 'sr-only'
              : 'mb-2 text-xs font-medium tracking-wide text-muted uppercase'
          "
        >
          {{ label() }}
        </legend>
      }

      <div [class]="listClasses()">
        @for (option of options(); track option.value) {
          <label [class]="optionClasses(option)" [attr.for]="id() + '-' + option.value">
            <input
              type="radio"
              class="peer sr-only"
              [id]="id() + '-' + option.value"
              [name]="name() || id()"
              [value]="option.value"
              [checked]="value() === option.value"
              [disabled]="isDisabled() || (option.disabled ?? false)"
              (change)="select(option.value)"
              (blur)="onTouched()"
            />

            <span [class]="markClasses()" aria-hidden="true">
              <span
                class="size-2 scale-0 rounded-full bg-on-brand transition-transform duration-150 ease-out motion-reduce:transition-none"
              ></span>
            </span>

            <span class="min-w-0 flex-1">
              <span class="block text-sm font-medium text-strong">{{ option.label }}</span>
              @if (option.description) {
                <span class="mt-0.5 block text-xs text-muted">{{ option.description }}</span>
              }
            </span>
          </label>
        }
      </div>

      @if (error()) {
        <p [id]="id() + '-error'" class="mt-1.5 text-xs font-medium text-danger" role="alert">
          {{ error() }}
        </p>
      } @else if (hint()) {
        <p [id]="id() + '-hint'" class="mt-1.5 text-xs text-muted">{{ hint() }}</p>
      }
    </fieldset>
  `,
})
export class UiRadioGroup implements ControlValueAccessor {
  readonly id = input<string>(uiId('radio'));
  readonly label = input<string | null>(null);
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly name = input<string | null>(null);
  readonly options = input<readonly UiRadioOption[]>([]);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly orientation = input<'vertical' | 'horizontal'>('vertical');
  /** Ogni opzione come scheda selezionabile. */
  readonly card = input(false, { transform: booleanAttribute });

  readonly value = model<string>('');

  private readonly formDisabled = signal(false);
  private onChangeFn: (value: string) => void = () => undefined;
  private onTouchedFn: () => void = () => undefined;

  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());

  protected readonly describedBy = computed(() => {
    if (this.error()) return `${this.id()}-error`;
    if (this.hint()) return `${this.id()}-hint`;
    return null;
  });

  protected readonly listClasses = computed(() =>
    cx(
      'flex gap-2',
      this.orientation() === 'horizontal' ? 'flex-row flex-wrap' : 'flex-col',
      this.card() ? '' : 'gap-1',
    ),
  );

  protected readonly markClasses = computed(() =>
    cx(
      'grid size-5 shrink-0 place-items-center rounded-full border bg-surface-raised',
      'transition-[background-color,border-color] duration-150 ease-out motion-reduce:transition-none',
      'peer-checked:border-brand peer-checked:bg-brand peer-checked:[&>span]:scale-100',
      'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
      this.error() ? 'border-danger' : 'border-input',
    ),
  );

  protected optionClasses(option: UiRadioOption): string {
    const selected = this.value() === option.value;
    const disabled = this.isDisabled() || (option.disabled ?? false);
    return cx(
      'flex min-h-11 cursor-pointer items-center gap-3 select-none',
      this.card()
        ? cx(
            'rounded-xl border bg-surface-raised p-3 transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none',
            selected ? 'border-brand ring-1 ring-brand' : 'border-subtle hover:border-input',
          )
        : 'py-1.5',
      disabled ? 'pointer-events-none opacity-60' : '',
    );
  }

  protected select(value: string): void {
    this.value.set(value);
    this.onChangeFn(value);
  }

  protected onTouched(): void {
    this.onTouchedFn();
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
