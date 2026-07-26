/**
 * Card di prodotto: il mattone del catalogo, della home e dei correlati.
 *
 * Scelte:
 * - **tutta la card è un solo link** (`<a>` che avvolge il contenuto): un target di click
 *   grande, un solo elemento nella navigazione da tastiera, nessun link annidato;
 * - `NgOptimizedImage` con `width`/`height` sempre presenti: lo spazio dell'immagine è
 *   riservato prima del caricamento, quindi nessun salto di layout (CLS);
 * - `priority` va passato **solo** alle prime immagini sopra la piega: è ciò che il browser
 *   deve scaricare per prima cosa (LCP);
 * - i badge non sono decorativi: «Esaurito» e la percentuale di sconto cambiano la decisione
 *   d'acquisto, quindi stanno nel markup e non in un tooltip.
 */
import { NgOptimizedImage } from '@angular/common';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import type { ProductListItem } from '../../../core/api/models';
import { UiBadge, UiCard, UiPrice, UiRating } from '../../../shared/ui';

/** Un prodotto è «nuovo» per 45 giorni: oltre, il badge perde credibilità. */
const NEW_FOR_DAYS = 45;

@Component({
  selector: 'app-product-card',
  imports: [NgOptimizedImage, RouterLink, UiBadge, UiCard, UiPrice, UiRating],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <ui-card padding="none" interactive class="group h-full overflow-hidden">
      <a
        [routerLink]="['/prodotto', product().slug]"
        class="flex h-full flex-col rounded-xl focus-ring"
        [attr.aria-label]="ariaLabel()"
      >
        <div class="relative aspect-square overflow-hidden bg-surface-sunken">
          @if (product().image_url; as imageUrl) {
            <img
              [ngSrc]="imageUrl"
              [alt]="product().image_alt ?? product().name"
              width="800"
              height="800"
              [priority]="priority()"
              class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          } @else {
            <span class="grid size-full place-items-center text-xs text-muted">
              Immagine non disponibile
            </span>
          }

          <div class="absolute top-2 left-2 flex flex-col items-start gap-1">
            @if (!product().in_stock) {
              <ui-badge tone="neutral" size="sm">Esaurito</ui-badge>
            } @else if (isLowStock()) {
              <ui-badge tone="warning" size="sm">Ultimi pezzi</ui-badge>
            }
            @if (discountPercent(); as percent) {
              <ui-badge tone="danger" size="sm">−{{ percent }}%</ui-badge>
            }
            @if (isNew()) {
              <ui-badge tone="brand" size="sm">Novità</ui-badge>
            }
          </div>
        </div>

        <div class="flex flex-1 flex-col gap-1 p-4">
          @if (product().brand; as brand) {
            <p class="text-xs tracking-wide text-muted uppercase">{{ brand }}</p>
          }

          <h3 class="text-sm leading-snug font-semibold text-strong">{{ product().name }}</h3>

          @if (product().subtitle; as subtitle) {
            <p class="line-clamp-2 text-xs text-muted">{{ subtitle }}</p>
          }

          @if (product().rating_count > 0) {
            <ui-rating
              class="mt-0.5"
              size="sm"
              [value]="product().rating_avg"
              [count]="product().rating_count"
            />
          }

          <div class="mt-auto pt-3">
            <ui-price
              [cents]="product().price_cents"
              [currency]="product().currency"
              [compareAtCents]="product().compare_at_cents"
            />
          </div>
        </div>
      </a>
    </ui-card>
  `,
})
export class ProductCard {
  readonly product = input.required<ProductListItem>();
  /** `true` solo per le immagini della prima schermata. */
  readonly priority = input(false, { transform: booleanAttribute });

  protected readonly discountPercent = computed(() => {
    const item = this.product();
    const compare = item.compare_at_cents;
    if (compare === null || compare <= item.price_cents) return null;
    return Math.round(((compare - item.price_cents) / compare) * 100);
  });

  protected readonly isLowStock = computed(() => {
    const item = this.product();
    return item.in_stock && item.available_qty > 0 && item.available_qty <= 5;
  });

  protected readonly isNew = computed(() => {
    const created = Date.parse(this.product().created_at);
    if (Number.isNaN(created)) return false;
    return Date.now() - created < NEW_FOR_DAYS * 24 * 60 * 60 * 1000;
  });

  /** Etichetta completa per chi naviga a voce: nome, marca e stato di disponibilità. */
  protected readonly ariaLabel = computed(() => {
    const item = this.product();
    const parts = [item.name];
    if (item.brand) parts.push(item.brand);
    parts.push(item.in_stock ? 'disponibile' : 'esaurito');
    return parts.join(', ');
  });
}
