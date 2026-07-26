import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';

import { cx, UiSize } from './types';

const CONTROL_SIZE: Record<UiSize, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-3.5 text-sm',
  lg: 'h-12 px-4 text-base',
};

const MULTILINE_SIZE: Record<UiSize, string> = {
  sm: 'min-h-20 px-3 py-2 text-sm',
  md: 'min-h-24 px-3.5 py-2.5 text-sm',
  lg: 'min-h-28 px-4 py-3 text-base',
};

/**
 * Classi condivise dai controlli testuali (input, textarea, select).
 * Il bordo usa `border-input` (contrasto >= 3:1 col fondo, WCAG 1.4.11) e non
 * `border-subtle`, che è una hairline decorativa e non basta per un controllo.
 */
export function uiControlClasses(options: {
  size: UiSize;
  invalid: boolean;
  multiline?: boolean;
  extra?: string;
}): string {
  return cx(
    'block w-full rounded-lg border bg-surface-raised text-strong shadow-xs',
    'transition-[border-color,background-color,box-shadow] duration-150 ease-out motion-reduce:transition-none',
    'placeholder:text-muted focus-ring',
    'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-muted disabled:shadow-none',
    'read-only:bg-surface-sunken read-only:text-default',
    options.invalid
      ? 'border-danger hover:border-danger focus:border-danger'
      : 'border-input hover:border-strong/40 focus:border-brand',
    options.multiline ? MULTILINE_SIZE[options.size] : CONTROL_SIZE[options.size],
    options.extra ?? '',
  );
}

/**
 * Involucro di un campo: etichetta collegata, hint ed errore.
 * I controlli del design system lo usano internamente; è esportato per le
 * feature che devono etichettare un controllo non standard (es. un date picker).
 *
 * Gli id derivano da `forId`: `<id>-hint` e `<id>-error`, gli stessi che i
 * controlli mettono in `aria-describedby`.
 */
@Component({
  selector: 'ui-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (label()) {
      <label
        [attr.for]="forId()"
        [class]="
          labelHidden()
            ? 'sr-only'
            : 'mb-1.5 flex items-center gap-1 text-xs font-medium tracking-wide text-muted uppercase'
        "
      >
        {{ label() }}
        @if (required()) {
          <span class="text-danger" aria-hidden="true">*</span>
        }
      </label>
    }

    <ng-content />

    @if (error()) {
      <p
        [id]="forId() + '-error'"
        class="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-danger"
        role="alert"
      >
        <svg
          class="mt-px size-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm.75 3.25v4.5h-1.5v-4.5h1.5Zm0 5.75v1.5h-1.5v-1.5h1.5Z"
          />
        </svg>
        {{ error() }}
      </p>
    } @else if (hint()) {
      <p [id]="forId() + '-hint'" class="mt-1.5 text-xs text-muted">{{ hint() }}</p>
    }
  `,
})
export class UiField {
  readonly label = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
  /** Id del controllo etichettato: serve a `for` e a comporre gli id di hint/errore. */
  readonly forId = input<string>('');
  /** Etichetta solo per screen reader (quando il contesto la rende ridondante). */
  readonly labelHidden = input(false, { transform: booleanAttribute });
}

/** `aria-describedby` da applicare al controllo dentro `ui-field`. */
export function uiDescribedBy(
  id: string,
  hint: string | null,
  error: string | null,
): string | null {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return null;
}

export { CONTROL_SIZE as UI_CONTROL_SIZE };
