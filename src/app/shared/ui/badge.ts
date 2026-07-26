import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

import { cx, UiTone } from './types';

const TONE: Record<UiTone, string> = {
  neutral: 'bg-surface-sunken text-default border-subtle',
  brand: 'bg-brand-subtle text-brand border-brand/20',
  success: 'bg-success-subtle text-success border-success/20',
  warning: 'bg-warning-subtle text-warning border-warning/25',
  danger: 'bg-danger-subtle text-danger border-danger/20',
  info: 'bg-info-subtle text-info border-info/20',
};

const DOT: Record<UiTone, string> = {
  neutral: 'bg-muted',
  brand: 'bg-brand',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
};

const SIZE = {
  sm: 'h-5 gap-1 px-2 text-xs',
  md: 'h-6 gap-1.5 px-2.5 text-xs',
} as const;

/**
 * Etichetta di stato. Il colore non è mai l'unico veicolo dell'informazione:
 * il testo dice sempre cosa succede (requisito WCAG 1.4.1).
 *
 * ```html
 * <ui-badge tone="success" dot>Pagato</ui-badge>
 * ```
 */
@Component({
  selector: 'ui-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `
    @if (dot()) {
      <span [class]="dotClasses()" aria-hidden="true"></span>
    }
    <ng-content />
  `,
})
export class UiBadge {
  readonly tone = input<UiTone>('neutral');
  readonly size = input<'sm' | 'md'>('md');
  /** Pallino colorato a sinistra: utile negli elenchi di stati. */
  readonly dot = input(false, { transform: booleanAttribute });

  protected readonly classes = computed(() =>
    cx(
      'inline-flex items-center rounded-full border font-medium whitespace-nowrap',
      SIZE[this.size()],
      TONE[this.tone()],
    ),
  );

  protected readonly dotClasses = computed(() =>
    cx('size-1.5 shrink-0 rounded-full', DOT[this.tone()]),
  );
}
