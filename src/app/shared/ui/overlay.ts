import { isPlatformBrowser } from '@angular/common';
import {
  afterRenderEffect,
  booleanAttribute,
  DestroyRef,
  Directive,
  DOCUMENT,
  ElementRef,
  inject,
  Injectable,
  input,
  model,
  output,
  PLATFORM_ID,
  viewChild,
} from '@angular/core';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  'summary',
  'audio[controls]',
  'video[controls]',
].join(',');

/**
 * Blocco dello scroll di fondo, con conteggio delle aperture annidate
 * (drawer del carrello + dialog di conferma dentro). Sul server non fa nulla.
 * Il salto di layout è evitato da `scrollbar-gutter: stable` in styles.css.
 */
@Injectable({ providedIn: 'root' })
export class UiScrollLock {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private depth = 0;
  private previousOverflow = '';

  lock(): void {
    if (!this.isBrowser) return;
    this.depth += 1;
    if (this.depth > 1) return;
    this.previousOverflow = this.document.body.style.overflow;
    this.document.body.style.overflow = 'hidden';
  }

  unlock(): void {
    if (!this.isBrowser || this.depth === 0) return;
    this.depth -= 1;
    if (this.depth > 0) return;
    this.document.body.style.overflow = this.previousOverflow;
  }
}

/** Elementi realmente raggiungibili con Tab dentro `root`. */
export function uiFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.offsetWidth > 0 || element.offsetHeight > 0,
  );
}

/** Tab e Shift+Tab restano dentro `root`. */
export function uiTrapTab(root: HTMLElement, event: KeyboardEvent): void {
  const items = uiFocusable(root);
  if (items.length === 0) {
    event.preventDefault();
    root.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = root.ownerDocument.activeElement;
  if (event.shiftKey && (active === first || active === root)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Comportamento comune a `ui-dialog` e `ui-drawer`: apertura come `model`,
 * chiusura con Escape o click sul backdrop, focus trap, ritorno del focus
 * all'elemento che ha aperto l'overlay, blocco dello scroll.
 *
 * Tutti gli accessi al DOM stanno in `afterRenderEffect`, che nel render lato
 * server non viene eseguito: nessun `document` nel costruttore.
 */
@Directive()
export abstract class UiOverlayBase {
  /** Two-way: `[(open)]="cartOpen"`. */
  readonly open = model<boolean>(false);
  readonly closeOnBackdrop = input(true, { transform: booleanAttribute });
  readonly closeOnEscape = input(true, { transform: booleanAttribute });
  /** Emesso a ogni chiusura, da qualunque via. */
  readonly closed = output<void>();

  protected readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');

  private readonly scrollLock = inject(UiScrollLock);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private restoreTarget: HTMLElement | null = null;
  private active = false;

  constructor() {
    afterRenderEffect(() => {
      if (this.open()) {
        this.activate();
      } else {
        this.deactivate();
      }
    });
    inject(DestroyRef).onDestroy(() => this.deactivate());
  }

  close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.closed.emit();
  }

  protected onBackdrop(): void {
    if (this.closeOnBackdrop()) this.close();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.closeOnEscape()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    const panel = this.panelRef()?.nativeElement;
    if (event.key === 'Tab' && panel) uiTrapTab(panel, event);
  }

  private activate(): void {
    if (!this.isBrowser || this.active) return;
    const panel = this.panelRef()?.nativeElement;
    if (!panel) return;
    this.active = true;
    const previous = this.document.activeElement;
    this.restoreTarget = previous instanceof HTMLElement ? previous : null;
    this.scrollLock.lock();
    const target = panel.querySelector<HTMLElement>('[data-autofocus]') ?? uiFocusable(panel)[0];
    (target ?? panel).focus({ preventScroll: true });
  }

  private deactivate(): void {
    if (!this.active) return;
    this.active = false;
    this.scrollLock.unlock();
    this.restoreTarget?.focus({ preventScroll: true });
    this.restoreTarget = null;
  }
}
