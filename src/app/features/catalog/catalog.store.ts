/**
 * Stato della lista prodotti: filtri, ordinamento, paginazione, risultati.
 *
 * **La query string è la fonte di verità.** Non esiste una copia dei filtri in memoria che
 * possa divergere dall'URL: si legge da `ActivatedRoute` e si scrive con `router.navigate`.
 * Conseguenze desiderate: la pagina è condivisibile, il tasto indietro funziona senza codice
 * dedicato e l'SSR rende esattamente ciò che l'URL richiede.
 *
 * Perché `combineLatest(paramMap, queryParamMap)` e non un `effect` sugli input di rotta:
 * i due observable emettono **in modo sincrono** alla sottoscrizione, quindi la richiesta
 * HTTP parte già durante la costruzione del componente. È ciò che permette all'SSR di
 * attendere la risposta e di servire HTML con i prodotti veri dentro.
 *
 * Contratto dell'URL (`/catalogo` e `/catalogo/:categorySlug`):
 *
 * | parametro     | valori                                              |
 * |---------------|-----------------------------------------------------|
 * | `categoria`   | slug di categoria (alternativa al segmento di path) |
 * | `q`           | ricerca full-text                                   |
 * | `min` / `max` | fascia di prezzo in **euro interi**                 |
 * | `disponibili` | `1` per i soli articoli disponibili                  |
 * | `sort`        | `newest\|relevance\|price_asc\|price_desc\|name_asc\|best_selling` |
 * | `page`        | pagina, 1-based                                     |
 *
 * I valori di default non vengono scritti nell'URL: `/catalogo` resta `/catalogo`.
 */
import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type ParamMap, Router } from '@angular/router';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs';

import { CatalogApi } from '../../core/api/catalog.service';
import type {
  Category,
  Page,
  ProductListItem,
  ProductListQuery,
  ProductSort,
} from '../../core/api/models';
import { type ApiErrorInfo, toApiError } from '../../core/utils/api-error';

/** Filtri della lista, già normalizzati. `null` significa «non applicato». */
export interface CatalogFilters {
  category: string | null;
  q: string | null;
  /** Euro interi: nell'URL i centesimi sarebbero illeggibili. */
  minEuro: number | null;
  maxEuro: number | null;
  inStockOnly: boolean;
  sort: ProductSort;
  page: number;
}

/** Chip di un filtro attivo, con l'informazione per rimuoverlo singolarmente. */
export type CatalogFilterKind = 'category' | 'q' | 'price' | 'stock';

export interface CatalogFilterChip {
  kind: CatalogFilterKind;
  label: string;
}

interface CatalogResult {
  status: 'loading' | 'ready' | 'error';
  page: Page<ProductListItem> | null;
  error: ApiErrorInfo | null;
}

/** 12 = multiplo di 2, 3 e 4: l'ultima riga è piena in ogni breakpoint della griglia. */
export const CATALOG_PAGE_SIZE = 12;

const SORT_VALUES: readonly ProductSort[] = [
  'relevance',
  'newest',
  'price_asc',
  'price_desc',
  'name_asc',
  'best_selling',
];

export const CATALOG_SORT_LABELS: Record<ProductSort, string> = {
  relevance: 'Più pertinenti',
  newest: 'Novità',
  price_asc: 'Prezzo crescente',
  price_desc: 'Prezzo decrescente',
  name_asc: 'Nome, A → Z',
  best_selling: 'Più venduti',
};

const LOADING: CatalogResult = { status: 'loading', page: null, error: null };

export const DEFAULT_CATALOG_FILTERS: CatalogFilters = {
  category: null,
  q: null,
  minEuro: null,
  maxEuro: null,
  inStockOnly: false,
  sort: 'newest',
  page: 1,
};

@Injectable()
export class CatalogStore {
  private readonly api = inject(CatalogApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly pageSize = CATALOG_PAGE_SIZE;

  /** Trigger di rilettura manuale (bottone «Riprova» dello stato di errore). */
  private readonly reload$ = new BehaviorSubject(0);

  private readonly filters$ = combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(
    map(([params, query]) => readFilters(params, query)),
    distinctUntilChanged((a, b) => filtersKey(a) === filtersKey(b)),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  readonly filters = toSignal(this.filters$, { initialValue: DEFAULT_CATALOG_FILTERS });

  /**
   * Categorie per il pannello filtri. Memoizzate nel servizio API, quindi condivise con
   * la testata: una sola richiesta e una sola voce nella transfer cache.
   */
  readonly categories = toSignal(this.api.categories().pipe(catchError(() => of<Category[]>([]))), {
    initialValue: [] as Category[],
  });

  private readonly result = toSignal(
    combineLatest([this.filters$, this.reload$]).pipe(
      switchMap(([filters]) =>
        this.api.listProducts(toProductQuery(filters, this.pageSize)).pipe(
          map((page): CatalogResult => ({ status: 'ready', page, error: null })),
          catchError((error: unknown) =>
            of<CatalogResult>({ status: 'error', page: null, error: toApiError(error) }),
          ),
          // Lo skeleton compare subito, senza aspettare la risposta.
          startWith(LOADING),
        ),
      ),
    ),
    { initialValue: LOADING },
  );

  // ── Lettura ──────────────────────────────────────────────────────────────

  readonly loading = computed(() => this.result().status === 'loading');
  readonly error = computed(() => this.result().error);
  readonly products = computed<readonly ProductListItem[]>(() => this.result().page?.items ?? []);
  readonly total = computed(() => this.result().page?.total ?? 0);
  readonly totalPages = computed(() => this.result().page?.pages ?? 0);
  readonly page = computed(() => this.filters().page);
  readonly isEmpty = computed(() => this.result().status === 'ready' && this.products().length === 0);

  /** Categorie di primo livello, ordinate: sono quelle offerte come filtro. */
  readonly rootCategories = computed(() =>
    this.categories()
      .filter((category) => category.parent_id === null)
      .sort((a, b) => a.position - b.position),
  );

  readonly currentCategory = computed(() => {
    const slug = this.filters().category;
    return slug ? (this.categories().find((category) => category.slug === slug) ?? null) : null;
  });

  /** `relevance` ha senso solo con una ricerca in corso: altrimenti non si offre. */
  readonly sortOptions = computed(() =>
    SORT_VALUES.filter((value) => value !== 'relevance' || this.filters().q !== null).map(
      (value) => ({ value, label: CATALOG_SORT_LABELS[value] }),
    ),
  );

  readonly hasActiveFilters = computed(() => this.chips().length > 0);

  /** Filtri attivi in forma di chip rimovibili. L'ordinamento non è un filtro. */
  readonly chips = computed<CatalogFilterChip[]>(() => {
    const filters = this.filters();
    const chips: CatalogFilterChip[] = [];
    if (filters.q) chips.push({ kind: 'q', label: `Ricerca: “${filters.q}”` });
    if (filters.category) {
      chips.push({
        kind: 'category',
        label: this.currentCategory()?.name ?? filters.category,
      });
    }
    const priceLabel = priceRangeLabel(filters.minEuro, filters.maxEuro);
    if (priceLabel) chips.push({ kind: 'price', label: priceLabel });
    if (filters.inStockOnly) chips.push({ kind: 'stock', label: 'Solo disponibili' });
    return chips;
  });

  /** Conteggio dei risultati in italiano, singolare compreso. */
  readonly resultLabel = computed(() => {
    const total = this.total();
    if (this.loading() && this.result().page === null) return 'Caricamento…';
    if (total === 0) return 'Nessun prodotto';
    return total === 1 ? '1 prodotto' : `${total} prodotti`;
  });

  // ── Comandi (tutti passano dall'URL) ─────────────────────────────────────

  setCategory(slug: string | null): void {
    this.go({ ...this.filters(), category: slug });
  }

  setSort(sort: ProductSort): void {
    this.go({ ...this.filters(), sort });
  }

  setPriceRange(minEuro: number | null, maxEuro: number | null): void {
    // Estremi invertiti: si scambiano invece di restituire zero risultati.
    const [min, max] =
      minEuro !== null && maxEuro !== null && minEuro > maxEuro
        ? [maxEuro, minEuro]
        : [minEuro, maxEuro];
    this.go({ ...this.filters(), minEuro: min, maxEuro: max });
  }

  setInStockOnly(inStockOnly: boolean): void {
    this.go({ ...this.filters(), inStockOnly });
  }

  /** Cambio pagina: unico comando che **non** azzera la paginazione. */
  setPage(page: number): void {
    this.go({ ...this.filters(), page }, { resetPage: false });
  }

  removeFilter(kind: CatalogFilterKind): void {
    const filters = this.filters();
    switch (kind) {
      case 'category':
        this.go({ ...filters, category: null });
        return;
      case 'q':
        this.go({ ...filters, q: null, sort: filters.sort === 'relevance' ? 'newest' : filters.sort });
        return;
      case 'price':
        this.go({ ...filters, minEuro: null, maxEuro: null });
        return;
      case 'stock':
        this.go({ ...filters, inStockOnly: false });
        return;
    }
  }

  clearFilters(): void {
    this.go({ ...DEFAULT_CATALOG_FILTERS, sort: this.filters().sort === 'relevance' ? 'newest' : this.filters().sort });
  }

  retry(): void {
    this.reload$.next(this.reload$.value + 1);
  }

  // ── Interno ──────────────────────────────────────────────────────────────

  /**
   * Scrive i filtri nell'URL. Se la categoria coincide con quella già presente nel path
   * (`/catalogo/tessili`, i link di testata e piè di pagina) la forma «bella» viene
   * conservata; in tutti gli altri casi si usa `?categoria=`.
   */
  private go(next: CatalogFilters, options?: { resetPage?: boolean }): void {
    const filters: CatalogFilters =
      options?.resetPage === false ? next : { ...next, page: 1 };

    const pathCategory = this.route.snapshot.paramMap.get('categorySlug');
    const keepPath = filters.category !== null && filters.category === pathCategory;

    void this.router.navigate(keepPath ? ['/catalogo', filters.category] : ['/catalogo'], {
      // I valori `null` vengono omessi dal router: l'URL resta pulito.
      queryParams: {
        categoria: keepPath ? null : filters.category,
        q: filters.q,
        min: filters.minEuro,
        max: filters.maxEuro,
        disponibili: filters.inStockOnly ? 1 : null,
        sort: filters.sort === defaultSort(filters.q) ? null : filters.sort,
        page: filters.page > 1 ? filters.page : null,
      },
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Funzioni pure: leggibili, testabili, senza dipendenze da Angular
// ─────────────────────────────────────────────────────────────────────────────

function nonEmpty(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Interi positivi; `0`, negativi e spazzatura diventano `null`. */
function positiveInt(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function defaultSort(q: string | null): ProductSort {
  return q ? 'relevance' : 'newest';
}

function readSort(value: string | null, q: string | null): ProductSort {
  const candidate = value as ProductSort | null;
  if (candidate && SORT_VALUES.includes(candidate)) {
    // `relevance` senza `q` il backend lo rifiuterebbe: si degrada al default.
    return candidate === 'relevance' && !q ? 'newest' : candidate;
  }
  return defaultSort(q);
}

export function readFilters(params: ParamMap, query: ParamMap): CatalogFilters {
  const q = nonEmpty(query.get('q'));
  return {
    category: params.get('categorySlug') ?? nonEmpty(query.get('categoria')),
    q,
    minEuro: positiveInt(query.get('min')),
    maxEuro: positiveInt(query.get('max')),
    inStockOnly: query.get('disponibili') === '1',
    sort: readSort(query.get('sort'), q),
    page: positiveInt(query.get('page')) ?? 1,
  };
}

function filtersKey(filters: CatalogFilters): string {
  return [
    filters.category ?? '',
    filters.q ?? '',
    filters.minEuro ?? '',
    filters.maxEuro ?? '',
    filters.inStockOnly ? '1' : '',
    filters.sort,
    filters.page,
  ].join('|');
}

/** Filtri → query del contratto. Gli importi tornano in **centesimi interi**. */
export function toProductQuery(filters: CatalogFilters, size: number): ProductListQuery {
  return {
    page: filters.page,
    size,
    q: filters.q ?? undefined,
    category: filters.category ?? undefined,
    min_price_cents: filters.minEuro !== null ? filters.minEuro * 100 : undefined,
    max_price_cents: filters.maxEuro !== null ? filters.maxEuro * 100 : undefined,
    sort: filters.sort,
    in_stock: filters.inStockOnly ? true : undefined,
  };
}

/** Etichetta della fascia di prezzo, `null` se non è stata scelta. */
export function priceRangeLabel(minEuro: number | null, maxEuro: number | null): string | null {
  if (minEuro !== null && maxEuro !== null) return `Da ${minEuro} € a ${maxEuro} €`;
  if (minEuro !== null) return `Da ${minEuro} €`;
  if (maxEuro !== null) return `Fino a ${maxEuro} €`;
  return null;
}

/** Percorso canonico di una lista: il path «bello» quando c'è solo la categoria. */
export function catalogCanonicalPath(filters: CatalogFilters): string {
  return filters.category ? `/catalogo/${filters.category}` : '/catalogo';
}
