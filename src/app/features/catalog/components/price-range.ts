/**
 * Fascia di prezzo: fasce preconfezionate più due campi liberi.
 *
 * Perché non uno slider a due maniglie: senza conoscere la distribuzione reale dei prezzi
 * uno slider è una lotteria, e su mobile è il controllo più difficile da centrare. Le fasce
 * risolvono il 90% dei casi con un tocco; i campi coprono il resto.
 *
 * I valori sono in **euro interi** perché finiscono nell'URL; la conversione in centesimi
 * avviene una sola volta, nello store.
 */
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';

import { UiButton, UiInput, cx } from '../../../shared/ui';

interface PricePreset {
  label: string;
  min: number | null;
  max: number | null;
}

const PRESETS: readonly PricePreset[] = [
  { label: 'Fino a 25 €', min: null, max: 25 },
  { label: '25 – 50 €', min: 25, max: 50 },
  { label: '50 – 100 €', min: 50, max: 100 },
  { label: '100 – 250 €', min: 100, max: 250 },
  { label: 'Oltre 250 €', min: 250, max: null },
];

@Component({
  selector: 'app-price-range',
  imports: [UiButton, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <fieldset>
      <legend class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Prezzo</legend>

      <div class="flex flex-wrap gap-2">
        @for (preset of presets; track preset.label) {
          <button
            type="button"
            [class]="presetClasses(preset)"
            [attr.aria-pressed]="isActive(preset)"
            (click)="applyPreset(preset)"
          >
            {{ preset.label }}
          </button>
        }
      </div>

      <div class="mt-3 flex items-end gap-2">
        <ui-input
          class="flex-1"
          label="Da"
          type="number"
          size="sm"
          inputmode="numeric"
          min="0"
          placeholder="0"
          withSuffix
          [value]="minText()"
          (valueChange)="minText.set($event)"
          (blurred)="apply()"
        >
          <span slot="suffix" class="text-xs">€</span>
        </ui-input>

        <ui-input
          class="flex-1"
          label="A"
          type="number"
          size="sm"
          inputmode="numeric"
          min="0"
          placeholder="—"
          withSuffix
          [value]="maxText()"
          (valueChange)="maxText.set($event)"
          (blurred)="apply()"
        >
          <span slot="suffix" class="text-xs">€</span>
        </ui-input>

        <ui-button variant="secondary" size="sm" (click)="apply()">Applica</ui-button>
      </div>
    </fieldset>
  `,
})
export class PriceRange {
  readonly minEuro = input<number | null>(null);
  readonly maxEuro = input<number | null>(null);

  readonly changed = output<{ min: number | null; max: number | null }>();

  protected readonly presets = PRESETS;

  /**
   * `linkedSignal`: il campo è modificabile dall'utente ma si riallinea da solo quando i
   * filtri cambiano da fuori (chip rimossa, tasto indietro, link condiviso).
   */
  protected readonly minText = linkedSignal(() => toText(this.minEuro()));
  protected readonly maxText = linkedSignal(() => toText(this.maxEuro()));

  private readonly current = computed(() => ({ min: this.minEuro(), max: this.maxEuro() }));

  protected isActive(preset: PricePreset): boolean {
    const { min, max } = this.current();
    return preset.min === min && preset.max === max;
  }

  protected presetClasses(preset: PricePreset): string {
    return cx(
      'inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium',
      'transition-colors duration-150 ease-out focus-ring motion-reduce:transition-none',
      this.isActive(preset)
        ? 'border-brand bg-brand-subtle text-brand'
        : 'border-subtle bg-surface-raised text-default hover:border-input hover:text-strong',
    );
  }

  protected applyPreset(preset: PricePreset): void {
    // Ritoccare la stessa fascia due volte la rimuove: è il comportamento atteso da un toggle.
    if (this.isActive(preset)) {
      this.changed.emit({ min: null, max: null });
      return;
    }
    this.changed.emit({ min: preset.min, max: preset.max });
  }

  protected apply(): void {
    const min = toNumber(this.minText());
    const max = toNumber(this.maxText());
    const { min: currentMin, max: currentMax } = this.current();
    if (min === currentMin && max === currentMax) return;
    this.changed.emit({ min, max });
  }
}

function toText(value: number | null): string {
  return value === null ? '' : String(value);
}

/** Testo → euro interi. Vuoto, zero e valori non numerici valgono «nessun limite». */
function toNumber(text: string): number | null {
  const parsed = Number.parseInt(text, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
