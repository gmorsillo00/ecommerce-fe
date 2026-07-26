/**
 * Campo di ricerca con suggerimenti.
 *
 * - debounce di **250 ms** e `distinctUntilChanged`: si digita “sedia” e parte una richiesta,
 *   non cinque;
 * - `switchMap` annulla la richiesta precedente, così l'ultima risposta è sempre quella
 *   dell'ultima parola scritta (senza, i suggerimenti “tornano indietro” quando una risposta
 *   lenta arriva dopo una veloce);
 * - da meno di due caratteri non si interroga il server;
 * - un errore sui suggerimenti non deve rovinare la pagina: si degrada a lista vuota.
 *
 * Accessibilità: pattern `combobox` + `listbox` con `aria-activedescendant`, navigazione con
 * le frecce, `Invio` apre il risultato evidenziato (o cerca), `Esc` chiude.
 */
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';

import { CatalogApi } from '../api/catalog.service';
import type { SuggestResponse } from '../api/models';
import { formatMoney } from '../utils/money';

const EMPTY: SuggestResponse = { products: [], categories: [] };

interface SuggestOption {
  id: string;
  kind: 'product' | 'category';
  label: string;
  slug: string;
  imageUrl: string | null;
  priceLabel: string | null;
}

@Component({
  selector: 'app-search-box',
  imports: [NgOptimizedImage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block w-full',
    // Click fuori: il pannello si chiude. Binding sull'host invece di `addEventListener`,
    // così Angular gestisce la rimozione e sul server non viene registrato nulla di attivo.
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <form role="search" class="relative" (submit)="submit($event)">
      <label class="sr-only" [attr.for]="inputId">Cerca nel catalogo</label>

      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        class="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path stroke-linecap="round" d="m20 20-3.5-3.5" />
      </svg>

      <input
        [id]="inputId"
        type="search"
        role="combobox"
        autocomplete="off"
        class="w-full rounded-full border border-subtle bg-surface py-2.5 pr-10 pl-10 text-sm text-default placeholder:text-muted focus-visible:border-brand focus-ring"
        [placeholder]="placeholder()"
        [value]="term()"
        [attr.aria-expanded]="isOpen()"
        [attr.aria-controls]="listId"
        [attr.aria-activedescendant]="activeId()"
        aria-autocomplete="list"
        (input)="onInput($event)"
        (focus)="panelOpen.set(true)"
        (keydown)="onKeydown($event)"
      />

      @if (term()) {
        <button
          type="button"
          class="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:bg-surface-sunken hover:text-strong focus-ring"
          aria-label="Cancella la ricerca"
          (click)="reset()"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="size-4" aria-hidden="true">
            <path stroke-linecap="round" d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      }
    </form>

    @if (isOpen()) {
      <div
        class="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-subtle bg-surface-raised shadow-xl"
      >
        <ul [id]="listId" role="listbox" aria-label="Suggerimenti di ricerca" class="max-h-96 overflow-y-auto py-1">
          @for (option of options(); track option.id; let i = $index) {
            <li
              [id]="optionId(i)"
              role="option"
              [attr.aria-selected]="i === activeIndex()"
              [class]="i === activeIndex() ? 'cursor-pointer bg-surface-sunken' : 'cursor-pointer'"
              (mouseenter)="activeIndex.set(i)"
              (click)="choose(option)"
            >
              <span class="flex items-center gap-3 px-3 py-2">
                @if (option.kind === 'product') {
                  @if (option.imageUrl) {
                    <img
                      [ngSrc]="option.imageUrl"
                      width="40"
                      height="40"
                      alt=""
                      class="size-10 shrink-0 rounded-md object-cover"
                    />
                  } @else {
                    <span class="size-10 shrink-0 rounded-md bg-surface-sunken" aria-hidden="true"></span>
                  }
                } @else {
                  <span
                    class="inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-sunken text-brand"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="size-5">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h10" />
                    </svg>
                  </span>
                }

                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm text-default">{{ option.label }}</span>
                  <span class="block text-xs text-muted">
                    {{ option.kind === 'product' ? 'Prodotto' : 'Categoria' }}
                  </span>
                </span>

                @if (option.priceLabel) {
                  <span class="shrink-0 text-sm text-default">{{ option.priceLabel }}</span>
                }
              </span>
            </li>
          } @empty {
            <li class="px-3 py-6 text-center text-sm text-muted" role="presentation">
              Nessun suggerimento per «{{ term() }}».
            </li>
          }
        </ul>

        <button
          type="button"
          class="block w-full border-t border-subtle px-3 py-2.5 text-left text-sm text-brand transition hover:bg-surface-sunken focus-ring"
          (click)="searchAll()"
        >
          Vedi tutti i risultati per «{{ term() }}»
        </button>
      </div>
    }
  `,
})
export class SearchBox {
  readonly placeholder = input('Cerca prodotti, marche, categorie…');
  /** Emesso quando l'utente conferma una ricerca: utile per chiudere il menu mobile. */
  readonly searched = output<string>();

  private readonly catalog = inject(CatalogApi);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Id univoci: nella pagina possono convivere più campi di ricerca (header e 404). */
  private static seq = 0;
  private readonly uid = `search-${++SearchBox.seq}`;
  protected readonly inputId = `${this.uid}-input`;
  protected readonly listId = `${this.uid}-list`;

  protected readonly term = signal('');
  protected readonly panelOpen = signal(false);
  protected readonly activeIndex = signal(-1);

  private readonly suggestions = toSignal(
    toObservable(this.term).pipe(
      map((value) => value.trim()),
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((query) =>
        query.length < 2
          ? of(EMPTY)
          : this.catalog.suggest(query).pipe(catchError(() => of(EMPTY))),
      ),
    ),
    { initialValue: EMPTY },
  );

  /** Prodotti e categorie in **una** lista: le frecce devono attraversarle senza salti. */
  protected readonly options = computed<SuggestOption[]>(() => {
    const data = this.suggestions();
    return [
      ...data.products.map((product) => ({
        id: `p-${product.slug}`,
        kind: 'product' as const,
        label: product.name,
        slug: product.slug,
        imageUrl: product.image_url,
        priceLabel: formatMoney(product.price_cents),
      })),
      ...data.categories.map((category) => ({
        id: `c-${category.slug}`,
        kind: 'category' as const,
        label: category.name,
        slug: category.slug,
        imageUrl: null,
        priceLabel: null,
      })),
    ];
  });

  protected readonly isOpen = computed(() => this.panelOpen() && this.term().trim().length >= 2);

  protected readonly activeId = computed(() => {
    const index = this.activeIndex();
    return this.isOpen() && index >= 0 ? this.optionId(index) : null;
  });

  protected onDocumentClick(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.panelOpen.set(false);
  }

  protected optionId(index: number): string {
    return `${this.uid}-option-${index}`;
  }

  protected onInput(event: Event): void {
    this.term.set((event.target as HTMLInputElement).value);
    this.panelOpen.set(true);
    this.activeIndex.set(-1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const total = this.options().length;

    switch (event.key) {
      case 'ArrowDown':
        if (!total) return;
        event.preventDefault();
        this.panelOpen.set(true);
        this.activeIndex.update((index) => (index + 1) % total);
        return;
      case 'ArrowUp':
        if (!total) return;
        event.preventDefault();
        this.panelOpen.set(true);
        this.activeIndex.update((index) => (index <= 0 ? total - 1 : index - 1));
        return;
      case 'Escape':
        this.panelOpen.set(false);
        this.activeIndex.set(-1);
        return;
      case 'Enter': {
        const active = this.options()[this.activeIndex()];
        if (this.isOpen() && active) {
          event.preventDefault();
          this.choose(active);
        }
        return;
      }
      case 'Tab':
        this.panelOpen.set(false);
        return;
      default:
        return;
    }
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.searchAll();
  }

  protected searchAll(): void {
    const query = this.term().trim();
    if (!query) return;
    this.panelOpen.set(false);
    this.searched.emit(query);
    void this.router.navigate(['/catalogo'], { queryParams: { q: query } });
  }

  protected choose(option: SuggestOption): void {
    this.panelOpen.set(false);
    this.searched.emit(option.label);
    const path =
      option.kind === 'product' ? ['/prodotto', option.slug] : ['/catalogo', option.slug];
    void this.router.navigate(path);
  }

  protected reset(): void {
    this.term.set('');
    this.activeIndex.set(-1);
    this.panelOpen.set(false);
  }
}
