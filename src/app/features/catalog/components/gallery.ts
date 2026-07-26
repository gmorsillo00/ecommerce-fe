/**
 * Galleria della scheda prodotto: immagine grande, miniature, zoom.
 *
 * - **L'immagine principale è la LCP della pagina**: `priority` è statico (non un binding),
 *   perché `NgOptimizedImage` non ammette che cambi dopo l'inizializzazione, e non deve
 *   cambiare: è sempre l'immagine grande.
 * - **Lo zoom segue il puntatore** (`transform-origin` calcolato dal mousemove) e ha anche un
 *   bottone, così funziona con il dito e con la tastiera e non solo col mouse.
 * - `linkedSignal`: quando la variante scelta ha una foto propria la galleria salta su quella,
 *   ma un clic manuale su una miniatura resta valido finché la variante non cambia di nuovo.
 * - Tutti gli accessi al DOM sono dentro gestori di eventi ⇒ nulla viene eseguito sul server.
 */
import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import type { ProductImage } from '../../../core/api/models';
import { cx } from '../../../shared/ui';

interface GallerySource {
  urls: readonly string[];
  highlight: string | null;
}

@Component({
  selector: 'app-gallery',
  imports: [NgOptimizedImage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (current(); as image) {
      <figure class="m-0">
        <div
          class="relative aspect-square overflow-hidden rounded-2xl border border-subtle bg-surface-sunken"
          (mouseenter)="zoomed.set(true)"
          (mouseleave)="zoomed.set(false)"
          (mousemove)="onPointerMove($event)"
        >
          <img
            [ngSrc]="image.url"
            [alt]="image.alt ?? productName()"
            width="800"
            height="800"
            priority
            [style.transform-origin]="origin()"
            [class]="mainImageClasses()"
          />

          <button
            type="button"
            class="absolute right-3 bottom-3 grid size-11 place-items-center rounded-full border border-subtle bg-surface-raised/90 text-default shadow-sm backdrop-blur transition-colors duration-150 hover:text-strong focus-ring motion-reduce:transition-none"
            [attr.aria-pressed]="zoomed()"
            [attr.aria-label]="zoomed() ? 'Riduci l’immagine' : 'Ingrandisci l’immagine'"
            (click)="toggleZoom()"
          >
            <svg
              class="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <circle cx="7" cy="7" r="4.5" />
              <path d="m10.5 10.5 3 3" />
              <path [attr.d]="zoomed() ? 'M5 7h4' : 'M7 5v4M5 7h4'" />
            </svg>
          </button>
        </div>

        <figcaption class="sr-only">{{ image.alt ?? productName() }}</figcaption>
      </figure>

      @if (images().length > 1) {
        <ul
          class="mt-3 flex gap-2 overflow-x-auto pb-1 no-scrollbar"
          role="list"
          (keydown)="onKeydown($event)"
        >
          @for (thumb of images(); track thumb.id; let i = $index) {
            <li>
              <button
                type="button"
                [class]="thumbClasses(i === index())"
                [attr.aria-current]="i === index() ? 'true' : null"
                [attr.aria-label]="'Immagine ' + (i + 1) + ' di ' + images().length"
                (click)="index.set(i)"
              >
                <img
                  [ngSrc]="thumb.url"
                  [alt]="thumb.alt ?? productName()"
                  width="200"
                  height="200"
                  class="size-full object-cover"
                />
              </button>
            </li>
          }
        </ul>
      }
    } @else {
      <div
        class="grid aspect-square place-items-center rounded-2xl border border-subtle bg-surface-sunken text-sm text-muted"
      >
        Immagine non disponibile
      </div>
    }
  `,
})
export class Gallery {
  readonly images = input<readonly ProductImage[]>([]);
  readonly productName = input('');
  /** Immagine della variante selezionata: la galleria vi si allinea. */
  readonly highlightUrl = input<string | null>(null);

  protected readonly zoomed = signal(false);
  protected readonly origin = signal('50% 50%');

  protected readonly index = linkedSignal<GallerySource, number>({
    source: () => ({
      urls: this.images().map((image) => image.url),
      highlight: this.highlightUrl(),
    }),
    computation: (source, previous) => {
      if (source.highlight) {
        const found = source.urls.indexOf(source.highlight);
        if (found >= 0) return found;
      }
      const kept = previous?.value ?? 0;
      return kept < source.urls.length ? kept : 0;
    },
  });

  protected readonly current = computed<ProductImage | null>(
    () => this.images()[this.index()] ?? this.images()[0] ?? null,
  );

  protected readonly mainImageClasses = computed(() =>
    cx(
      'size-full object-cover transition-transform duration-300 ease-out motion-reduce:transition-none',
      this.zoomed() ? 'scale-150 cursor-zoom-out' : 'scale-100 cursor-zoom-in',
    ),
  );

  protected toggleZoom(): void {
    this.zoomed.update((zoomed) => !zoomed);
    if (!this.zoomed()) this.origin.set('50% 50%');
  }

  /** Il punto sotto il puntatore resta fermo mentre l'immagine si ingrandisce. */
  protected onPointerMove(event: MouseEvent): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = clampPercent(((event.clientX - rect.left) / rect.width) * 100);
    const y = clampPercent(((event.clientY - rect.top) / rect.height) * 100);
    this.origin.set(`${x}% ${y}%`);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const last = this.images().length - 1;
    const next =
      event.key === 'ArrowRight'
        ? Math.min(last, this.index() + 1)
        : Math.max(0, this.index() - 1);
    this.index.set(next);

    const list = event.currentTarget as HTMLElement;
    list.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  }

  protected thumbClasses(active: boolean): string {
    return cx(
      'block size-16 shrink-0 overflow-hidden rounded-lg border bg-surface-sunken sm:size-20',
      'transition-[border-color,opacity] duration-150 ease-out focus-ring motion-reduce:transition-none',
      active ? 'border-brand opacity-100' : 'border-subtle opacity-70 hover:opacity-100',
    );
  }
}

function clampPercent(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)));
}
