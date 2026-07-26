/**
 * Indicatore di robustezza della password: barra a quattro segmenti + elenco dei requisiti
 * che si spuntano mentre si scrive.
 *
 * Il colore non è mai l'unico veicolo dell'informazione (WCAG 1.4.1): accanto alla barra
 * c'è sempre l'etichetta testuale, e ogni requisito ha un'icona diversa (spunta / cerchio)
 * oltre al colore.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  PASSWORD_RULES,
  PASSWORD_SCORE_LABELS,
  passwordScore,
  type PasswordRule,
} from './password-policy';

interface RuleState {
  readonly id: string;
  readonly label: string;
  readonly required: boolean;
  readonly met: boolean;
}

/** Classi complete (mai concatenate): Tailwind fa scanning testuale del sorgente. */
const SEGMENT_TONE: readonly string[] = [
  'bg-surface-sunken',
  'bg-danger',
  'bg-warning',
  'bg-info',
  'bg-success',
];

const LABEL_TONE: readonly string[] = [
  'text-muted',
  'text-danger',
  'text-warning',
  'text-info',
  'text-success',
];

@Component({
  selector: 'app-password-strength',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex items-center gap-2">
      <div class="flex flex-1 gap-1" aria-hidden="true">
        @for (segment of segments(); track $index) {
          <span
            class="h-1.5 flex-1 rounded-full transition-colors duration-200 ease-out motion-reduce:transition-none"
            [class]="segment"
          ></span>
        }
      </div>
      <p [class]="labelClasses()">{{ label() }}</p>
    </div>

    <!-- Un solo annuncio per gli screen reader: l'elenco sotto è già leggibile -->
    <p class="sr-only" aria-live="polite">Robustezza della password: {{ label() }}</p>

    <ul class="mt-3 grid gap-1.5 sm:grid-cols-2">
      @for (rule of rules(); track rule.id) {
        <li class="flex items-start gap-2 text-xs" [class]="rule.met ? 'text-success' : 'text-muted'">
          @if (rule.met) {
            <svg
              class="mt-0.5 size-3.5 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m3.5 8.5 3 3 6-7" />
            </svg>
            <span class="sr-only">Requisito soddisfatto:</span>
          } @else {
            <svg class="mt-0.5 size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="4" stroke="currentColor" stroke-width="1.4" />
            </svg>
            <span class="sr-only">Requisito da soddisfare:</span>
          }
          <span>{{ rule.label }}</span>
        </li>
      }
    </ul>
  `,
})
export class PasswordStrength {
  /** Valore corrente del campo password. */
  readonly value = input<string>('');

  private readonly score = computed(() => passwordScore(this.value()));

  protected readonly label = computed(() =>
    this.value() ? (PASSWORD_SCORE_LABELS[this.score()] ?? '') : 'Scegli una password',
  );

  protected readonly labelClasses = computed(
    () => `w-28 shrink-0 text-right text-xs font-semibold ${LABEL_TONE[this.score()]}`,
  );

  /** Quattro segmenti: quanti sono accesi dipende dal punteggio. */
  protected readonly segments = computed(() => {
    const score = this.score();
    const tone = SEGMENT_TONE[score];
    return Array.from({ length: 4 }, (_unused, index) =>
      index < score ? tone : 'bg-surface-sunken',
    );
  });

  protected readonly rules = computed<RuleState[]>(() => {
    const value = this.value();
    return PASSWORD_RULES.map((rule: PasswordRule) => ({
      id: rule.id,
      label: rule.label,
      required: rule.required,
      met: value.length > 0 && rule.test(value),
    }));
  });
}
