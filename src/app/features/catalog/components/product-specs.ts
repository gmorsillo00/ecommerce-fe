/**
 * Descrizione, specifiche tecniche, spedizione e resi in accordion.
 *
 * Costruito su `<details>`/`<summary>` nativi e non su un accordion fatto a mano:
 * - il contenuto è **nell'HTML** anche quando la sezione è chiusa ⇒ indicizzabile e
 *   ricercabile con Ctrl+F, che è il motivo per cui la scheda prodotto esiste;
 * - apertura, tastiera e `aria-expanded` li gestisce il browser, gratis e senza bug;
 * - funziona anche senza JavaScript.
 *
 * La prima sezione è aperta: la descrizione è ciò che l'utente sta cercando.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { formatMoney, formatTaxRate } from '../../../core/utils/money';

interface SpecRow {
  label: string;
  value: string;
}

@Component({
  selector: 'app-product-specs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="divide-y divide-subtle overflow-hidden rounded-xl border border-subtle bg-surface-raised">
      @if (description(); as text) {
        <details class="group" open>
          <summary
            class="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-4 text-sm font-semibold text-strong focus-ring sm:px-5"
          >
            Descrizione
            <svg
              class="size-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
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
          </summary>
          <div class="px-4 pb-5 sm:px-5">
            <p class="max-w-prose text-sm leading-relaxed text-default">{{ text }}</p>
          </div>
        </details>
      }

      @if (rows().length) {
        <details class="group" [open]="description() === null">
          <summary
            class="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-4 text-sm font-semibold text-strong focus-ring sm:px-5"
          >
            Specifiche tecniche
            <svg
              class="size-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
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
          </summary>
          <div class="px-4 pb-5 sm:px-5">
            <dl class="divide-y divide-subtle text-sm">
              @for (row of rows(); track row.label) {
                <div class="flex items-baseline justify-between gap-4 py-2">
                  <dt class="text-muted">{{ row.label }}</dt>
                  <dd class="text-right font-medium text-strong">{{ row.value }}</dd>
                </div>
              }
            </dl>
          </div>
        </details>
      }

      <details class="group">
        <summary
          class="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-4 text-sm font-semibold text-strong focus-ring sm:px-5"
        >
          Spedizione e resi
          <svg
            class="size-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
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
        </summary>
        <div class="px-4 pb-5 sm:px-5">
          <ul class="max-w-prose list-disc space-y-1.5 pl-5 text-sm text-default">
            <li>Spedizione gratuita per ordini da {{ freeShippingLabel() }}.</li>
            <li>Consegna in 2-4 giorni lavorativi con corriere tracciato.</li>
            <li>Resi entro 14 giorni dalla consegna, nell'imballo originale.</li>
            <li>IVA {{ taxLabel() }} inclusa nel prezzo esposto.</li>
          </ul>
        </div>
      </details>
    </div>
  `,
})
export class ProductSpecs {
  readonly description = input<string | null>(null);
  readonly attributes = input<Record<string, string>>({});
  readonly taxRateBp = input<number | null>(null);
  readonly freeShippingThresholdCents = input<number | null>(null);
  /** Codice della variante scelta: aggiunto in coda alle specifiche. */
  readonly sku = input<string | null>(null);

  protected readonly rows = computed<SpecRow[]>(() => {
    const rows = Object.entries(this.attributes()).map(([label, value]) => ({ label, value }));
    const sku = this.sku();
    if (sku) rows.push({ label: 'Codice articolo', value: sku });
    return rows;
  });

  protected readonly freeShippingLabel = computed(() =>
    formatMoney(this.freeShippingThresholdCents() ?? 5900),
  );

  protected readonly taxLabel = computed(() => formatTaxRate(this.taxRateBp() ?? 2200));
}
