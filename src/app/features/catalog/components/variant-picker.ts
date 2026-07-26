/**
 * Selettore di varianti guidato dalle **opzioni** (Colore, Misura…), non dall'elenco piatto
 * degli SKU: è così che l'utente ragiona.
 *
 * Regole implementate:
 * - i valori che porterebbero a una **combinazione inesistente** sono disabilitati (non
 *   nascosti: sapere che il verde esiste solo in taglia grande è un'informazione utile);
 * - i valori che esistono ma sono **esauriti** restano scegliibili e barrati, così si vede
 *   subito che il pezzo c'è ma non ora;
 * - se la nuova scelta rompe la combinazione corrente, le altre opzioni si riallineano da sole
 *   sulla prima variante disponibile che contiene il valore appena scelto: l'utente non deve
 *   indovinare quale altro menu toccare;
 * - i colori usano `hex_color` del contratto come `background-color` inline. È **dato**, non
 *   stile inventato: nessun token semantico può rappresentare «Ruggine».
 *
 * La logica sta in funzioni pure esportate: la scheda prodotto le usa per calcolare la
 * variante corrente senza duplicare le regole.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { ProductOption, Variant } from '../../../core/api/models';
import { cx } from '../../../shared/ui';

/** Mappa `optionId → optionValueId`. */
export type VariantSelection = Readonly<Record<string, string>>;

interface ValueView {
  id: string;
  label: string;
  hexColor: string | null;
  selected: boolean;
  /** Esiste una variante attiva con questa combinazione. */
  exists: boolean;
  inStock: boolean;
}

interface OptionView {
  id: string;
  name: string;
  isColor: boolean;
  selectedLabel: string | null;
  values: ValueView[];
}

@Component({
  selector: 'app-variant-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex flex-col gap-5">
      @for (option of view(); track option.id) {
        <fieldset>
          <legend class="mb-2 flex flex-wrap items-baseline gap-2 text-sm">
            <span class="font-medium text-strong">{{ option.name }}</span>
            @if (option.selectedLabel) {
              <span class="text-muted">{{ option.selectedLabel }}</span>
            }
          </legend>

          <div class="flex flex-wrap gap-2" role="group" [attr.aria-label]="option.name">
            @for (value of option.values; track value.id) {
              @if (option.isColor) {
                <button
                  type="button"
                  [class]="swatchClasses(value)"
                  [disabled]="!value.exists"
                  [attr.aria-pressed]="value.selected"
                  [attr.aria-label]="valueAriaLabel(option, value)"
                  [attr.title]="value.label"
                  (click)="picked.emit({ optionId: option.id, valueId: value.id })"
                >
                  <span
                    class="size-7 rounded-full border border-strong/15"
                    [style.background-color]="value.hexColor"
                    aria-hidden="true"
                  ></span>
                  @if (!value.inStock) {
                    <span
                      class="pointer-events-none absolute inset-x-1 top-1/2 h-px -rotate-45 bg-danger"
                      aria-hidden="true"
                    ></span>
                  }
                </button>
              } @else {
                <button
                  type="button"
                  [class]="pillClasses(value)"
                  [disabled]="!value.exists"
                  [attr.aria-pressed]="value.selected"
                  [attr.aria-label]="valueAriaLabel(option, value)"
                  (click)="picked.emit({ optionId: option.id, valueId: value.id })"
                >
                  {{ value.label }}
                </button>
              }
            }
          </div>
        </fieldset>
      }
    </div>
  `,
})
export class VariantPicker {
  readonly options = input<readonly ProductOption[]>([]);
  readonly variants = input<readonly Variant[]>([]);
  readonly selection = input<VariantSelection>({});

  readonly picked = output<{ optionId: string; valueId: string }>();

  protected readonly view = computed<OptionView[]>(() => {
    const options = [...this.options()].sort((a, b) => a.position - b.position);
    const variants = this.variants();
    const selection = this.selection();

    return options.map((option) => {
      const selectedId = selection[option.id] ?? null;
      const values = [...option.values]
        .sort((a, b) => a.position - b.position)
        .map((value): ValueView => {
          const matching = matchingVariants(variants, selection, option.id, value.id);
          return {
            id: value.id,
            label: value.value,
            hexColor: value.hex_color,
            selected: value.id === selectedId,
            exists: matching.length > 0,
            inStock: matching.some((variant) => variant.in_stock),
          };
        });

      return {
        id: option.id,
        name: option.name,
        isColor: option.values.some((value) => value.hex_color !== null),
        selectedLabel: values.find((value) => value.selected)?.label ?? null,
        values,
      };
    });
  });

  protected valueAriaLabel(option: OptionView, value: ValueView): string {
    const state = !value.exists ? 'combinazione non disponibile' : value.inStock ? '' : 'esaurito';
    return [option.name, value.label, state].filter(Boolean).join(', ');
  }

  protected swatchClasses(value: ValueView): string {
    return cx(
      'relative grid size-11 place-items-center rounded-full border-2',
      'transition-[border-color,opacity] duration-150 ease-out focus-ring motion-reduce:transition-none',
      value.selected ? 'border-brand' : 'border-transparent hover:border-input',
      value.exists ? '' : 'cursor-not-allowed opacity-35',
    );
  }

  protected pillClasses(value: ValueView): string {
    return cx(
      'inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-medium',
      'transition-colors duration-150 ease-out focus-ring motion-reduce:transition-none',
      value.selected
        ? 'border-brand bg-brand text-on-brand'
        : 'border-input bg-surface-raised text-strong hover:bg-surface-sunken',
      value.exists ? '' : 'cursor-not-allowed line-through opacity-40',
      value.exists && !value.inStock && !value.selected ? 'text-muted line-through' : '',
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Logica pura delle combinazioni
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Varianti attive compatibili con `valueId` sull'opzione `optionId`, tenendo fisse le scelte
 * fatte sulle **altre** opzioni. Vuoto ⇒ la combinazione non esiste.
 */
function matchingVariants(
  variants: readonly Variant[],
  selection: VariantSelection,
  optionId: string,
  valueId: string,
): Variant[] {
  const others = Object.entries(selection)
    .filter(([id]) => id !== optionId)
    .map(([, value]) => value);

  return variants.filter(
    (variant) =>
      variant.is_active &&
      variant.option_value_ids.includes(valueId) &&
      others.every((other) => variant.option_value_ids.includes(other)),
  );
}

/** Selezione completa corrispondente a una variante. */
export function selectionFromVariant(
  options: readonly ProductOption[],
  variant: Variant,
): VariantSelection {
  const selection: Record<string, string> = {};
  for (const option of options) {
    const value = option.values.find((candidate) =>
      variant.option_value_ids.includes(candidate.id),
    );
    if (value) selection[option.id] = value.id;
  }
  return selection;
}

/**
 * Selezione iniziale: la prima variante attiva **disponibile**. Aprire una scheda già
 * posizionata su un articolo esaurito è il modo più rapido per perdere una vendita.
 */
export function initialVariantSelection(
  options: readonly ProductOption[],
  variants: readonly Variant[],
): VariantSelection {
  const preferred =
    variants.find((variant) => variant.is_active && variant.in_stock) ??
    variants.find((variant) => variant.is_active) ??
    variants[0];
  return preferred ? selectionFromVariant(options, preferred) : {};
}

/** Variante che corrisponde **esattamente** alla selezione, `null` se non esiste. */
export function findVariant(
  variants: readonly Variant[],
  selection: VariantSelection,
): Variant | null {
  const wanted = Object.values(selection);
  if (wanted.length === 0) return null;
  return (
    variants.find(
      (variant) =>
        variant.is_active &&
        variant.option_value_ids.length === wanted.length &&
        wanted.every((valueId) => variant.option_value_ids.includes(valueId)),
    ) ?? null
  );
}

/**
 * Applica la scelta di un valore. Se la combinazione risultante non esiste, si riallineano
 * le altre opzioni sulla prima variante disponibile che contiene il valore scelto.
 */
export function applyValue(
  options: readonly ProductOption[],
  variants: readonly Variant[],
  selection: VariantSelection,
  optionId: string,
  valueId: string,
): VariantSelection {
  const next: VariantSelection = { ...selection, [optionId]: valueId };
  if (findVariant(variants, next)) return next;

  const candidates = variants.filter(
    (variant) => variant.is_active && variant.option_value_ids.includes(valueId),
  );
  const chosen = candidates.find((variant) => variant.in_stock) ?? candidates[0];
  return chosen ? selectionFromVariant(options, chosen) : next;
}
