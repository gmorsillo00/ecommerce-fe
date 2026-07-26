/**
 * Scheda prodotto: la pagina che deve vendere e che deve essere trovata su Google.
 *
 * Dati durante l'SSR
 * ------------------
 * `slug` si legge da `ActivatedRoute.paramMap`, che emette **in modo sincrono** alla
 * sottoscrizione: la richiesta del prodotto parte durante la costruzione del componente,
 * `HttpClient` registra un pending task e il rendering server aspetta la risposta. Con gli
 * input di rotta (`withComponentInputBinding`) il valore arriverebbe solo dopo il primo
 * change detection, e l'HTML servito rischierebbe di essere il guscio vuoto.
 *
 * SEO
 * ---
 * Titolo, description, Open Graph, canonical e **JSON-LD `Product`** (nome, immagini, prezzo,
 * disponibilità, `aggregateRating` e le recensioni migliori) più un `BreadcrumbList`. Sono i
 * dati che generano lo snippet con stelle e prezzo nei risultati di ricerca.
 *
 * Varianti
 * --------
 * La selezione è per **opzione** (Colore, Misura…), non per SKU; le combinazioni inesistenti
 * sono disabilitate e una scelta incoerente riallinea da sola le altre opzioni. La logica sta
 * in `components/variant-picker.ts` come funzioni pure.
 */
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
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

import { CatalogApi } from '../../../core/api/catalog.service';
import { StoreApi } from '../../../core/api/store.service';
import type { Page, ProductDetail, Review, ReviewInput } from '../../../core/api/models';
import { AuthStore } from '../../../core/state/auth.store';
import { CartStore } from '../../../core/state/cart.store';
import { ToastStore } from '../../../core/state/toast.store';
import { type ApiErrorInfo, toApiError } from '../../../core/utils/api-error';
import { formatMoney } from '../../../core/utils/money';
import {
  UiBadge,
  UiBreadcrumb,
  type UiBreadcrumbItem,
  UiButton,
  UiPrice,
  UiQuantityStepper,
  UiRating,
  UiSkeleton,
  type UiTone,
} from '../../../shared/ui';
import { BuyBar } from '../components/buy-bar';
import { Gallery } from '../components/gallery';
import { ProductGrid } from '../components/product-grid';
import { ProductSpecs } from '../components/product-specs';
import { ReviewForm } from '../components/review-form';
import { ReviewList } from '../components/review-list';
import { ReviewSummary } from '../components/review-summary';
import { CatalogSeo, schemaPrice, seoDescription } from '../components/seo';
import { type VariantSelection, VariantPicker, applyValue, findVariant, initialVariantSelection } from '../components/variant-picker';

interface ProductState {
  status: 'loading' | 'ready' | 'error';
  product: ProductDetail | null;
  error: ApiErrorInfo | null;
}

interface ReviewsState {
  loading: boolean;
  page: Page<Review> | null;
}

const REVIEWS_PAGE_SIZE = 5;

const PRODUCT_LOADING: ProductState = { status: 'loading', product: null, error: null };
const REVIEWS_LOADING: ReviewsState = { loading: true, page: null };

@Component({
  selector: 'app-product',
  imports: [
    BuyBar,
    Gallery,
    ProductGrid,
    ProductSpecs,
    ReviewForm,
    ReviewList,
    ReviewSummary,
    UiBadge,
    UiBreadcrumb,
    UiButton,
    UiPrice,
    UiQuantityStepper,
    UiRating,
    UiSkeleton,
    VariantPicker,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block pb-24 lg:pb-0' },
  template: `
    @if (product(); as item) {
      <div class="container-page py-6 sm:py-10">
        <ui-breadcrumb [items]="breadcrumb()" />

        <div class="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-12">
          <app-gallery
            [images]="item.images"
            [productName]="item.name"
            [highlightUrl]="variant()?.image_url ?? null"
          />

          <div class="flex flex-col">
            @if (item.brand; as brand) {
              <p class="text-xs font-semibold tracking-[0.14em] text-brand uppercase">{{ brand }}</p>
            }

            <h1 class="mt-2 text-3xl font-semibold sm:text-4xl">{{ item.name }}</h1>

            @if (item.subtitle; as subtitle) {
              <p class="mt-2 text-base text-muted">{{ subtitle }}</p>
            }

            @if (item.rating_count > 0) {
              <a
                href="#recensioni"
                class="mt-3 inline-flex w-fit items-center gap-2 rounded-md py-1 focus-ring"
              >
                <ui-rating size="sm" [value]="item.rating_avg" [count]="item.rating_count" />
                <span class="text-xs text-brand underline decoration-1 underline-offset-4">
                  Leggi le recensioni
                </span>
              </a>
            }

            <div class="mt-5 flex flex-wrap items-center gap-3">
              <ui-price
                size="lg"
                [cents]="priceCents()"
                [currency]="item.currency"
                [compareAtCents]="compareAtCents()"
              />
              @if (availability(); as state) {
                <ui-badge [tone]="state.tone" dot>{{ state.text }}</ui-badge>
              }
            </div>

            <p class="mt-1 text-xs text-muted">IVA inclusa · {{ shippingNote() }}</p>

            @if (item.options.length) {
              <app-variant-picker
                class="mt-7"
                [options]="item.options"
                [variants]="item.variants"
                [selection]="selection()"
                (picked)="pick($event)"
              />
            }

            <div class="mt-8 flex flex-wrap items-center gap-3">
              <ui-quantity-stepper
                size="lg"
                [value]="qty()"
                (valueChange)="qty.set($event)"
                [max]="maxQty()"
                [disabled]="!canBuy()"
              />

              <ui-button
                size="lg"
                class="flex-1"
                fullWidth
                [disabled]="!canBuy()"
                [loading]="adding()"
                (click)="addToCart()"
              >
                {{ canBuy() ? 'Aggiungi al carrello' : 'Non disponibile' }}
              </ui-button>
            </div>

            @if (variant(); as selected) {
              <p class="mt-3 text-xs text-muted">
                Variante selezionata: {{ selected.name }} · codice {{ selected.sku }}
              </p>
            }

            <app-product-specs
              class="mt-8"
              [description]="item.description"
              [attributes]="item.attributes"
              [taxRateBp]="item.tax_rate_bp"
              [freeShippingThresholdCents]="freeShippingThreshold()"
              [sku]="variant()?.sku ?? null"
            />
          </div>
        </div>

        <!-- Recensioni -->
        <section id="recensioni" class="mt-16 border-t border-subtle pt-10 sm:mt-20">
          <h2 class="text-2xl font-semibold sm:text-3xl">Recensioni</h2>

          <div class="mt-6 grid gap-10 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-14">
            <div>
              @if (item.rating_count > 0) {
                <app-review-summary
                  [average]="item.rating_avg"
                  [count]="item.rating_count"
                  [distribution]="reviewDistribution()"
                  [canReview]="auth.isAuthenticated() && !reviewFormOpen()"
                  (writeRequested)="reviewFormOpen.set(true)"
                />
              } @else {
                <p class="text-sm text-muted">
                  Ancora nessuna recensione: questo pezzo è entrato in selezione da poco.
                </p>
                @if (auth.isAuthenticated() && !reviewFormOpen()) {
                  <ui-button class="mt-3" variant="secondary" size="sm" (click)="reviewFormOpen.set(true)">
                    Scrivi la prima recensione
                  </ui-button>
                }
              }

              @if (!auth.isAuthenticated()) {
                <div class="mt-5 rounded-xl border border-subtle bg-surface-sunken p-4">
                  <p class="text-sm text-default">
                    Le recensioni le scrive chi ha un account: così sappiamo che dietro c'è una
                    persona.
                  </p>
                  <ui-button class="mt-3" variant="secondary" size="sm" link="/accedi">
                    Accedi per recensire
                  </ui-button>
                </div>
              }
            </div>

            <div class="min-w-0">
              @if (reviewFormOpen()) {
                <app-review-form
                  class="mb-8"
                  [submitting]="reviewSubmitting()"
                  [errorMessage]="reviewError()"
                  (submitted)="submitReview($event)"
                  (cancelled)="closeReviewForm()"
                />
              }

              <app-review-list
                [reviews]="reviews()"
                [loading]="reviewsLoading()"
                [total]="reviewsTotal()"
                [page]="reviewsPage()"
                [pageSize]="reviewsPageSize"
                (pageChanged)="setReviewsPage($event)"
              />
            </div>
          </div>
        </section>

        @if (item.related.length) {
          <section class="mt-16 border-t border-subtle pt-10 sm:mt-20">
            <h2 class="text-2xl font-semibold sm:text-3xl">Sta bene con</h2>
            <p class="mt-2 text-sm text-muted">Altri pezzi della stessa selezione.</p>
            <app-product-grid class="mt-8" [products]="item.related" />
          </section>
        }
      </div>

      <app-buy-bar
        [productName]="item.name"
        [priceCents]="priceCents()"
        [compareAtCents]="compareAtCents()"
        [currency]="item.currency"
        [inStock]="canBuy()"
        [disabled]="!canBuy()"
        [loading]="adding()"
        (added)="addToCart()"
      />
    } @else if (state().status === 'loading') {
      <div class="container-page py-10">
        <div class="grid gap-8 lg:grid-cols-2 lg:gap-12">
          <ui-skeleton variant="rect" class="aspect-square" />
          <div class="flex flex-col gap-4">
            <ui-skeleton width="35%" />
            <ui-skeleton variant="rect" height="2.5rem" width="80%" />
            <ui-skeleton [lines]="3" />
            <ui-skeleton variant="rect" height="3rem" width="45%" />
            <ui-skeleton variant="rect" height="3rem" />
          </div>
        </div>
      </div>
    } @else if (notFound()) {
      <div class="container-page py-20 text-center">
        <h1 class="text-3xl font-semibold">Questo prodotto non c'è più</h1>
        <p class="mx-auto mt-3 max-w-prose text-sm text-muted">
          Può essere uscito dalla selezione o avere un indirizzo diverso. Nel catalogo c'è
          quasi sempre qualcosa che gli somiglia.
        </p>
        <div class="mt-8 flex flex-wrap justify-center gap-3">
          <ui-button size="lg" link="/catalogo">Vai al catalogo</ui-button>
          <ui-button size="lg" variant="secondary" link="/">Torna alla home</ui-button>
        </div>
      </div>
    } @else {
      <div class="container-page py-20 text-center" role="alert">
        <h1 class="text-2xl font-semibold">Non riusciamo a caricare la scheda</h1>
        <p class="mx-auto mt-3 max-w-prose text-sm text-muted">{{ state().error?.message }}</p>
        <ui-button class="mt-6" variant="secondary" (click)="reload()">Riprova</ui-button>
      </div>
    }
  `,
})
export class ProductPage {
  private readonly catalog = inject(CatalogApi);
  private readonly storeApi = inject(StoreApi);
  private readonly route = inject(ActivatedRoute);
  private readonly cart = inject(CartStore);
  private readonly toasts = inject(ToastStore);
  private readonly seo = inject(CatalogSeo);
  protected readonly auth = inject(AuthStore);

  protected readonly reviewsPageSize = REVIEWS_PAGE_SIZE;

  private readonly reviewForm = viewChild(ReviewForm);

  /** Rilettura del prodotto: dopo una recensione la media va aggiornata. */
  private readonly reload$ = new BehaviorSubject(0);
  private readonly reviewsPage$ = new BehaviorSubject(1);

  private readonly slug$ = this.route.paramMap.pipe(
    map((params) => params.get('slug') ?? ''),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  protected readonly slug = toSignal(this.slug$, { initialValue: '' });

  protected readonly state = toSignal(
    combineLatest([this.slug$, this.reload$]).pipe(
      switchMap(([slug]) =>
        this.catalog.getProduct(slug).pipe(
          map((product): ProductState => ({ status: 'ready', product, error: null })),
          catchError((error: unknown) =>
            of<ProductState>({ status: 'error', product: null, error: toApiError(error) }),
          ),
          startWith(PRODUCT_LOADING),
        ),
      ),
    ),
    { initialValue: PRODUCT_LOADING },
  );

  private readonly reviewsState = toSignal(
    this.slug$.pipe(
      switchMap((slug) => {
        // Cambiando prodotto la paginazione delle recensioni ricomincia da capo.
        this.reviewsPage$.next(1);
        return this.reviewsPage$.pipe(
          switchMap((page) =>
            this.catalog.listReviews(slug, { page, size: REVIEWS_PAGE_SIZE }).pipe(
              map((result): ReviewsState => ({ loading: false, page: result })),
              catchError(() => of<ReviewsState>({ loading: false, page: null })),
              startWith(REVIEWS_LOADING),
            ),
          ),
        );
      }),
    ),
    { initialValue: REVIEWS_LOADING },
  );

  private readonly settings = toSignal(this.storeApi.settings().pipe(catchError(() => of(null))), {
    initialValue: null,
  });

  protected readonly adding = signal(false);
  protected readonly reviewFormOpen = signal(false);
  protected readonly reviewSubmitting = signal(false);
  protected readonly reviewError = signal<string | null>(null);

  // ── Derivati ─────────────────────────────────────────────────────────────

  protected readonly product = computed(() => this.state().product);
  protected readonly notFound = computed(() => this.state().error?.status === 404);

  protected readonly selection = linkedSignal<ProductDetail | null, VariantSelection>({
    source: () => this.product(),
    computation: (product) =>
      product ? initialVariantSelection(product.options, product.variants) : {},
  });

  /** Variante corrispondente alla selezione; se non esiste, la prima attiva. */
  protected readonly variant = computed(() => {
    const product = this.product();
    if (!product) return null;
    return (
      findVariant(product.variants, this.selection()) ??
      product.variants.find((candidate) => candidate.is_active) ??
      null
    );
  });

  protected readonly priceCents = computed(
    () => this.variant()?.price_cents ?? this.product()?.price_cents ?? 0,
  );

  protected readonly compareAtCents = computed(
    () => this.variant()?.compare_at_cents ?? this.product()?.compare_at_cents ?? null,
  );

  protected readonly maxQty = computed(() =>
    Math.max(1, Math.min(99, this.variant()?.available_qty ?? 1)),
  );

  /** La quantità torna a 1 quando si cambia variante: 7 pezzi del blu non sono 7 del grigio. */
  protected readonly qty = linkedSignal<string, number>({
    source: () => this.variant()?.id ?? '',
    computation: () => 1,
  });

  protected readonly canBuy = computed(() => {
    const variant = this.variant();
    return variant !== null && variant.in_stock && variant.available_qty > 0;
  });

  protected readonly availability = computed<{ tone: UiTone; text: string } | null>(() => {
    const variant = this.variant();
    if (!variant) return null;
    if (!variant.in_stock || variant.available_qty <= 0) {
      return { tone: 'neutral', text: 'Esaurito' };
    }
    if (variant.is_low_stock || variant.available_qty <= 3) {
      return {
        tone: 'warning',
        text:
          variant.available_qty === 1
            ? 'Ultimo pezzo disponibile'
            : `Ultimi ${variant.available_qty} pezzi`,
      };
    }
    return { tone: 'success', text: 'Disponibile, spedito in 24 ore' };
  });

  protected readonly freeShippingThreshold = computed(
    () => this.settings()?.free_shipping_threshold_cents ?? null,
  );

  protected readonly shippingNote = computed(() => {
    const threshold = this.freeShippingThreshold();
    return threshold === null
      ? 'spedizione calcolata al checkout'
      : `spedizione gratuita da ${formatMoney(threshold)}`;
  });

  protected readonly reviews = computed<readonly Review[]>(
    () => this.reviewsState().page?.items ?? [],
  );
  protected readonly reviewsLoading = computed(() => this.reviewsState().loading);
  protected readonly reviewsTotal = computed(() => this.reviewsState().page?.total ?? 0);
  protected readonly reviewsPage = computed(() => this.reviewsState().page?.page ?? 1);

  /**
   * Distribuzione delle stelle solo quando la pagina caricata contiene **tutte** le
   * recensioni: un istogramma calcolato su cinque recensioni su cinquanta è un dato falso.
   */
  protected readonly reviewDistribution = computed<number[] | null>(() => {
    const page = this.reviewsState().page;
    if (!page || page.total === 0 || page.items.length !== page.total) return null;
    const buckets = [0, 0, 0, 0, 0];
    for (const review of page.items) {
      const index = Math.min(5, Math.max(1, Math.round(review.rating))) - 1;
      buckets[index] += 1;
    }
    return buckets;
  });

  protected readonly breadcrumb = computed<UiBreadcrumbItem[]>(() => {
    const product = this.product();
    const items: UiBreadcrumbItem[] = [
      { label: 'Home', link: '/' },
      { label: 'Catalogo', link: '/catalogo' },
    ];
    if (product?.category) {
      items.push({ label: product.category.name, link: ['/catalogo', product.category.slug] });
    }
    if (product) items.push({ label: product.name });
    return items;
  });

  constructor() {
    effect(() => {
      const product = this.product();
      if (!product) return;
      this.seo.apply({
        title: `${product.name}${product.brand ? ` — ${product.brand}` : ''} | Aurelia`,
        description: seoDescription(
          product.description ??
            product.subtitle ??
            `${product.name} da Aurelia: ${formatMoney(product.price_cents, product.currency)}, spedizione tracciata e resi entro 14 giorni.`,
        ),
        path: `/prodotto/${product.slug}`,
        type: 'product',
        imageUrl: product.image_url,
        imageAlt: product.image_alt ?? product.name,
        jsonLd: this.jsonLd(product),
      });
    });

    inject(DestroyRef).onDestroy(() => this.seo.reset());
  }

  // ── Comandi ──────────────────────────────────────────────────────────────

  protected pick(event: { optionId: string; valueId: string }): void {
    const product = this.product();
    if (!product) return;
    this.selection.set(
      applyValue(product.options, product.variants, this.selection(), event.optionId, event.valueId),
    );
  }

  protected addToCart(): void {
    const variant = this.variant();
    if (!variant || !this.canBuy()) return;
    this.adding.set(true);
    // `CartStore` apre il drawer e mostra i propri messaggi (anche `OUT_OF_STOCK`).
    this.cart.add(variant.id, this.qty()).subscribe({
      next: () => this.adding.set(false),
      error: () => this.adding.set(false),
    });
  }

  protected setReviewsPage(page: number): void {
    this.reviewsPage$.next(page);
  }

  protected closeReviewForm(): void {
    this.reviewFormOpen.set(false);
    this.reviewError.set(null);
  }

  protected submitReview(input: ReviewInput): void {
    const slug = this.slug();
    if (!slug) return;
    this.reviewSubmitting.set(true);
    this.reviewError.set(null);

    this.catalog.createReview(slug, input).subscribe({
      next: () => {
        this.reviewSubmitting.set(false);
        this.reviewFormOpen.set(false);
        this.reviewForm()?.reset();
        this.reviewsPage$.next(1);
        // Il prodotto si rilegge: `rating_avg` e `rating_count` sono cambiati.
        this.reload$.next(this.reload$.value + 1);
        this.toasts.success('Grazie della recensione', 'È già visibile sulla scheda.');
      },
      error: (error: unknown) => {
        this.reviewSubmitting.set(false);
        const info = toApiError(error);
        this.reviewError.set(
          info.code === 'CONFLICT'
            ? 'Hai già recensito questo prodotto: una recensione per persona.'
            : info.message,
        );
      },
    });
  }

  protected reload(): void {
    this.reload$.next(this.reload$.value + 1);
  }

  // ── Dati strutturati ─────────────────────────────────────────────────────

  /**
   * `Product` + `BreadcrumbList`. Il prezzo è quello della variante scelta, la disponibilità
   * segue lo stock reale: dati sbagliati qui producono uno snippet sbagliato, che è peggio di
   * nessuno snippet.
   */
  private jsonLd(product: ProductDetail): Record<string, unknown>[] {
    const variant = this.variant();
    const images = product.images.length
      ? product.images.map((image) => image.url)
      : product.image_url
        ? [product.image_url]
        : undefined;

    const canonical = this.seo.url(`/prodotto/${product.slug}`);

    const productLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': canonical,
      name: product.name,
      description: product.description ?? product.subtitle ?? product.name,
      image: images,
      sku: variant?.sku,
      brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
      category: product.category?.name,
      offers: {
        '@type': 'Offer',
        url: canonical,
        priceCurrency: product.currency,
        price: schemaPrice(this.priceCents()),
        itemCondition: 'https://schema.org/NewCondition',
        availability: this.canBuy()
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      },
    };

    if (product.rating_count > 0) {
      productLd['aggregateRating'] = {
        '@type': 'AggregateRating',
        ratingValue: product.rating_avg,
        reviewCount: product.rating_count,
        bestRating: 5,
        worstRating: 1,
      };
    }

    const reviews = this.reviews();
    if (reviews.length) {
      productLd['review'] = reviews.slice(0, 3).map((review) => ({
        '@type': 'Review',
        reviewRating: { '@type': 'Rating', ratingValue: review.rating, bestRating: 5 },
        name: review.title ?? undefined,
        reviewBody: review.body,
        datePublished: review.created_at,
        author: { '@type': 'Person', name: review.author_name },
      }));
    }

    const trail = this.breadcrumb();
    const breadcrumbLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: trail.map((item, index) => {
        const path = linkToPath(item.link);
        return {
          '@type': 'ListItem',
          position: index + 1,
          name: item.label,
          item: path === undefined ? undefined : this.seo.url(path),
        };
      }),
    };

    return [productLd, breadcrumbLd];
  }
}

/** `['/catalogo', 'tessili']` → `/catalogo/tessili`; l'ultima voce non ha link. */
function linkToPath(link: string | unknown[] | undefined): string | undefined {
  if (link === undefined) return undefined;
  if (typeof link === 'string') return link;
  return `/${link.map((part) => String(part)).join('/')}`.replace(/\/{2,}/g, '/');
}
