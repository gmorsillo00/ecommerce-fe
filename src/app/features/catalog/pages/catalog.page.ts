/**
 * Catalogo: griglia, filtri, ordinamento, paginazione.
 *
 * Tutto lo stato vive nella query string (vedi `CatalogStore`): l'URL è condivisibile, il
 * tasto indietro funziona e l'SSR rende esattamente la lista richiesta. Questa pagina è
 * quindi sottile — orchestra store e componenti presentazionali, non contiene logica di
 * filtro né chiamate HTTP.
 *
 * Su desktop i filtri stanno in una colonna appiccicata; sotto `lg` diventano un drawer dal
 * basso, dove il pollice arriva. Il pannello è **lo stesso componente**: nessuna variante
 * mobile da tenere allineata.
 *
 * SEO: la pagina di categoria è indicizzabile e canonica su `/catalogo/<slug>`; qualunque
 * combinazione di filtri o pagina successiva alla prima è `noindex, follow` — è contenuto
 * duplicato che consumerebbe budget di scansione senza portare traffico.
 */
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';

import type { ProductSort } from '../../../core/api/models';
import {
  UiBreadcrumb,
  type UiBreadcrumbItem,
  UiButton,
  UiDrawer,
  UiEmptyState,
  UiPagination,
} from '../../../shared/ui';
import { ActiveFilters } from '../components/active-filters';
import { CategoryChips } from '../components/category-chips';
import { FiltersPanel } from '../components/filters-panel';
import { ProductGrid } from '../components/product-grid';
import { CatalogSeo, seoDescription } from '../components/seo';
import { SortSelect } from '../components/sort-select';
import { CatalogStore, catalogCanonicalPath } from '../catalog.store';

@Component({
  selector: 'app-catalog',
  imports: [
    ActiveFilters,
    CategoryChips,
    FiltersPanel,
    ProductGrid,
    SortSelect,
    UiBreadcrumb,
    UiButton,
    UiDrawer,
    UiEmptyState,
    UiPagination,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CatalogStore],
  host: { class: 'block' },
  template: `
    <div class="container-page py-6 sm:py-10">
      <ui-breadcrumb [items]="breadcrumb()" />

      <header class="mt-4 max-w-3xl">
        <h1 class="text-3xl font-semibold sm:text-4xl">{{ heading() }}</h1>
        @if (intro(); as text) {
          <p class="mt-3 text-sm text-muted sm:text-base">{{ text }}</p>
        }
      </header>

      <!-- Scorciatoia per categoria: su desktop la stessa scelta è nella colonna filtri -->
      <app-category-chips
        class="mt-6 lg:hidden"
        [categories]="store.rootCategories()"
        [active]="store.filters().category"
        [totalCount]="allProductsCount()"
        (selected)="store.setCategory($event)"
      />

      <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-4">
        <p class="text-sm text-muted" aria-live="polite">{{ store.resultLabel() }}</p>

        <div class="flex items-center gap-2">
          <ui-button variant="secondary" size="sm" class="lg:hidden" (click)="filtersOpen.set(true)">
            <svg
              slot="start"
              class="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M2 4.5h12M4.5 8h7M6.5 11.5h3" />
            </svg>
            Filtri
            @if (store.chips().length) {
              <span
                slot="end"
                class="inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-semibold text-on-brand"
                >{{ store.chips().length }}</span
              >
            }
          </ui-button>

          <app-sort-select
            [options]="store.sortOptions()"
            [value]="store.filters().sort"
            (changed)="onSortChange($event)"
          />
        </div>
      </div>

      @if (store.hasActiveFilters()) {
        <app-active-filters
          class="mt-4"
          [chips]="store.chips()"
          (removed)="store.removeFilter($event)"
          (cleared)="store.clearFilters()"
        />
      }

      <div class="mt-6 grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] xl:gap-10">
        <aside class="hidden lg:block" aria-label="Filtri">
          <div class="sticky top-24">
            <app-filters-panel
              [categories]="store.rootCategories()"
              [filters]="store.filters()"
              [hasActiveFilters]="store.hasActiveFilters()"
              (categoryChanged)="store.setCategory($event)"
              (priceChanged)="store.setPriceRange($event.min, $event.max)"
              (stockChanged)="store.setInStockOnly($event)"
              (cleared)="store.clearFilters()"
            />
          </div>
        </aside>

        <div class="min-w-0">
          @if (store.error(); as error) {
            <div
              class="rounded-xl border border-danger/30 bg-danger-subtle p-6 text-center"
              role="alert"
            >
              <h2 class="text-base font-semibold text-strong">Non riusciamo a caricare il catalogo</h2>
              <p class="mx-auto mt-2 max-w-prose text-sm text-default">{{ error.message }}</p>
              <ui-button class="mt-4" variant="secondary" (click)="store.retry()">Riprova</ui-button>
            </div>
          } @else if (store.isEmpty()) {
            <ui-empty-state
              title="Nessun prodotto con questi filtri"
              description="Prova ad allargare la fascia di prezzo, oppure guarda tutto il catalogo: sono ventinove pezzi, si sfogliano in fretta."
            >
              <ui-button slot="action" (click)="store.clearFilters()">Azzera i filtri</ui-button>
              <ui-button slot="action" variant="secondary" link="/catalogo">
                Vedi tutto il catalogo
              </ui-button>
            </ui-empty-state>
          } @else {
            <app-product-grid
              [products]="store.products()"
              [loading]="store.loading()"
              [skeletonCount]="store.pageSize"
              [priorityCount]="2"
              [columns]="3"
            />

            <ui-pagination
              class="mt-10"
              [page]="store.page()"
              [total]="store.total()"
              [pageSize]="store.pageSize"
              (pageChange)="store.setPage($event)"
            />
          }
        </div>
      </div>
    </div>

    <!-- Filtri su mobile: drawer dal basso, con il conteggio dei risultati nel footer -->
    <ui-drawer [(open)]="filtersOpen" side="bottom" title="Filtri" [subtitle]="store.resultLabel()">
      <app-filters-panel
        [categories]="store.rootCategories()"
        [filters]="store.filters()"
        [hasActiveFilters]="store.hasActiveFilters()"
        (categoryChanged)="store.setCategory($event)"
        (priceChanged)="store.setPriceRange($event.min, $event.max)"
        (stockChanged)="store.setInStockOnly($event)"
        (cleared)="store.clearFilters()"
      />

      <div slot="footer">
        <ui-button fullWidth size="lg" (click)="filtersOpen.set(false)">
          Vedi {{ store.resultLabel() }}
        </ui-button>
      </div>
    </ui-drawer>
  `,
})
export class CatalogPage {
  protected readonly store = inject(CatalogStore);
  private readonly seo = inject(CatalogSeo);

  protected readonly filtersOpen = signal(false);

  protected readonly breadcrumb = computed<UiBreadcrumbItem[]>(() => {
    const items: UiBreadcrumbItem[] = [{ label: 'Home', link: '/' }];
    const category = this.store.currentCategory();
    if (category) {
      items.push({ label: 'Catalogo', link: '/catalogo' }, { label: category.name });
    } else {
      items.push({ label: 'Catalogo' });
    }
    return items;
  });

  protected readonly heading = computed(() => {
    const filters = this.store.filters();
    if (filters.q) return `Risultati per “${filters.q}”`;
    return this.store.currentCategory()?.name ?? 'Tutto il catalogo';
  });

  protected readonly intro = computed(() => {
    const filters = this.store.filters();
    if (filters.q) return null;
    return (
      this.store.currentCategory()?.description ??
      'Ventinove pezzi scelti uno per uno: legno massello, lana tessuta in Italia, ceramica smaltata a mano. Nessun riempitivo di catalogo.'
    );
  });

  /** Somma dei prodotti di tutte le categorie: il conteggio della chip «Tutto». */
  protected readonly allProductsCount = computed(() =>
    this.store.rootCategories().reduce((sum, category) => sum + category.product_count, 0),
  );

  constructor() {
    effect(() => {
      const filters = this.store.filters();
      const category = this.store.currentCategory();
      const title = filters.q
        ? `Ricerca “${filters.q}” — Aurelia`
        : category
          ? `${category.name} — Aurelia`
          : 'Catalogo — Aurelia';

      // Solo la categoria «nuda» è una pagina da indicizzare: filtri e pagine successive
      // sono viste della stessa lista.
      const noindex =
        filters.page > 1 ||
        filters.q !== null ||
        filters.minEuro !== null ||
        filters.maxEuro !== null ||
        filters.inStockOnly;

      this.seo.apply({
        title,
        description: seoDescription(
          category?.description ??
            (filters.q
              ? `Prodotti che corrispondono a “${filters.q}” nel catalogo di Aurelia.`
              : 'Il catalogo completo di Aurelia: borse a mano, a spalla, tracolla, tote, clutch e mini. Spedizione gratuita sopra 300 €.'),
        ),
        path: catalogCanonicalPath(filters),
        type: 'website',
        imageUrl: category?.image_url ?? this.store.products()[0]?.image_url ?? null,
        imageAlt: category?.name ?? 'Catalogo Aurelia',
        noindex,
      });
    });

    inject(DestroyRef).onDestroy(() => this.seo.reset());
  }

  protected onSortChange(value: string): void {
    this.store.setSort(value as ProductSort);
  }
}
