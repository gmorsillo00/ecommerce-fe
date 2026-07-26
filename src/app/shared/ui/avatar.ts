import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

import { cx, UiSize } from './types';

const BOX: Record<UiSize, string> = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-12 text-base',
};

/** Toni di fondo per le iniziali: scelti dal nome, così restano stabili. */
const TONES = [
  'bg-brand-subtle text-brand',
  'bg-success-subtle text-success',
  'bg-warning-subtle text-warning',
  'bg-info-subtle text-info',
  'bg-danger-subtle text-danger',
];

/**
 * Avatar con iniziali di riserva. Il tono è derivato dal nome (somma dei
 * caratteri): lo stesso utente ha sempre lo stesso colore, sul server e nel
 * browser, senza stato condiviso.
 *
 * ```html
 * <ui-avatar name="Giulia Morsillo" size="sm" />
 * ```
 */
@Component({
  selector: 'ui-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `
    @if (src()) {
      <img
        [src]="src()"
        [alt]="name()"
        class="size-full object-cover"
        loading="lazy"
        decoding="async"
      />
    } @else {
      <span aria-hidden="true">{{ initials() }}</span>
      <span class="sr-only">{{ name() }}</span>
    }
  `,
})
export class UiAvatar {
  readonly name = input('');
  readonly src = input<string | null>(null);
  readonly size = input<UiSize>('md');
  /** Angoli arrotondati invece del cerchio (loghi, immagini di prodotto). */
  readonly squared = input(false, { transform: booleanAttribute });

  protected readonly initials = computed(() => {
    const parts = this.name().trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  });

  private readonly tone = computed(() => {
    const name = this.name();
    let sum = 0;
    for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
    return TONES[sum % TONES.length];
  });

  protected readonly classes = computed(() =>
    cx(
      'inline-grid shrink-0 place-items-center overflow-hidden border border-subtle font-semibold select-none',
      this.squared() ? 'rounded-lg' : 'rounded-full',
      BOX[this.size()],
      this.src() ? 'bg-surface-sunken' : this.tone(),
    ),
  );
}
