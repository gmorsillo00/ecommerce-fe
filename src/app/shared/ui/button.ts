import { NgTemplateOutlet } from '@angular/common';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { UiSpinner } from './spinner';
import { cx, UiSize } from './types';

export type UiButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';

const BASE =
  'relative inline-flex shrink-0 select-none items-center justify-center rounded-lg border ' +
  'font-medium tracking-tight whitespace-nowrap focus-ring ' +
  'transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out ' +
  'active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100';

const VARIANT: Record<UiButtonVariant, string> = {
  primary: 'border-transparent bg-brand text-on-brand shadow-xs hover:bg-brand-hover',
  secondary: 'border-input bg-surface-raised text-strong hover:bg-surface-sunken',
  ghost: 'border-transparent bg-transparent text-default hover:bg-surface-sunken hover:text-strong',
  danger: 'border-transparent bg-danger text-on-danger shadow-xs hover:bg-danger-hover',
  link: 'border-transparent bg-transparent text-brand underline decoration-1 underline-offset-4 hover:text-brand-hover hover:decoration-2',
};

const SIZE: Record<UiSize, string> = {
  sm: 'h-9 gap-1.5 px-3 text-sm touch-target',
  md: 'h-11 gap-2 px-4 text-sm',
  lg: 'h-12 gap-2 px-5 text-base',
};

const ICON_SIZE: Record<UiSize, string> = {
  sm: 'size-9 gap-0 p-0 touch-target',
  md: 'size-11 gap-0 p-0',
  lg: 'size-12 gap-0 p-0',
};

const LINK_SIZE: Record<UiSize, string> = {
  sm: 'h-auto gap-1 px-0 text-xs',
  md: 'h-auto gap-1.5 px-0 text-sm',
  lg: 'h-auto gap-1.5 px-0 text-base',
};

/**
 * Bottone del sistema. Renderizza `<button>`, oppure `<a>` se si passa `link`
 * (rotta interna) o `href` (link esterno): un bottone che naviga deve essere un
 * link, altrimenti si perdono apri-in-nuova-scheda e menu contestuale.
 *
 * Il `click` nativo risale dall'elemento interno all'host, quindi
 * `<ui-button (click)="salva()">` funziona; quando è disabilitato o in
 * caricamento il browser non emette l'evento.
 *
 * ```html
 * <ui-button variant="primary" size="lg" [loading]="saving()" fullWidth>Paga ora</ui-button>
 * <ui-button variant="ghost" iconOnly aria-label="Chiudi"><svg …/></ui-button>
 * <ui-button variant="secondary" [link]="['/catalogo']">Continua lo shopping</ui-button>
 * ```
 */
@Component({
  selector: 'ui-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, UiSpinner],
  host: {
    class: 'inline-flex',
    '[class.w-full]': 'fullWidth()',
  },
  template: `
    @if (link() !== null) {
      <a
        [routerLink]="link()"
        [class]="classes()"
        [attr.aria-label]="ariaLabel()"
        [attr.aria-disabled]="isDisabled() ? 'true' : null"
        [attr.tabindex]="isDisabled() ? -1 : null"
      >
        <ng-container [ngTemplateOutlet]="body" />
      </a>
    } @else if (href() !== null) {
      <a
        [href]="href()"
        [attr.target]="target()"
        [attr.rel]="target() === '_blank' ? 'noopener' : null"
        [class]="classes()"
        [attr.aria-label]="ariaLabel()"
        [attr.aria-disabled]="isDisabled() ? 'true' : null"
      >
        <ng-container [ngTemplateOutlet]="body" />
      </a>
    } @else {
      <button
        [type]="type()"
        [class]="classes()"
        [disabled]="isDisabled()"
        [attr.aria-label]="ariaLabel()"
        [attr.aria-busy]="loading() ? 'true' : null"
      >
        <ng-container [ngTemplateOutlet]="body" />
      </button>
    }

    <ng-template #body>
      @if (loading()) {
        <ui-spinner [size]="size() === 'lg' ? 'md' : 'sm'" label="Attendere" />
      } @else {
        <ng-content select="[slot=start]" />
      }
      <ng-content />
      <ng-content select="[slot=end]" />
    </ng-template>
  `,
})
export class UiButton {
  readonly variant = input<UiButtonVariant>('primary');
  readonly size = input<UiSize>('md');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  /** Solo icona: box quadrato. `aria-label` diventa obbligatorio. */
  readonly iconOnly = input(false, { transform: booleanAttribute });
  readonly fullWidth = input(false, { transform: booleanAttribute });
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });
  /** Rotta interna: renderizza `<a routerLink>`. */
  readonly link = input<string | unknown[] | null>(null);
  /** URL assoluto: renderizza `<a href>`. */
  readonly href = input<string | null>(null);
  readonly target = input<string | null>(null);

  protected readonly isDisabled = computed(() => this.disabled() || this.loading());

  protected readonly classes = computed(() => {
    const variant = this.variant();
    const size = this.size();
    const sizing =
      variant === 'link' ? LINK_SIZE[size] : this.iconOnly() ? ICON_SIZE[size] : SIZE[size];
    return cx(
      BASE,
      VARIANT[variant],
      sizing,
      this.fullWidth() ? 'w-full' : '',
      this.isDisabled() ? 'pointer-events-none opacity-50 shadow-none' : '',
    );
  });
}
