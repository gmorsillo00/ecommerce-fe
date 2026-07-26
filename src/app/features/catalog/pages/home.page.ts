/**
 * Home del negozio — Aurelia, pelletteria femminile.
 *
 * Tutti i dati arrivano **durante l'SSR**: `toSignal` su osservabili creati nei campi della
 * classe: la sottoscrizione parte alla costruzione del componente, `HttpClient` registra un
 * pending task e il rendering server attende le risposte. Il risultato è HTML con nomi,
 * prezzi e recensioni veri — indicizzabile e leggibile senza JavaScript.
 *
 * Ogni flusso ha il suo `catchError`: se il backend non risponde per le recensioni, la home
 * perde una sezione, non si spegne. Senza, `toSignal` rilancerebbe l'errore in fase di
 * rendering e la pagina intera diventerebbe un 500.
 *
 * `featured$` è condiviso (`shareReplay`) fra la griglia in evidenza, l'eroe e la prova
 * sociale: una sola richiesta, una sola voce nella transfer cache.
 *
 * TESTI — il tono è quello di un marchio adulto: nessun benvenuto, nessun superlativo, solo
 * misure e conseguenze («si ripara», «resta in catalogo», «quaranta esemplari»). L'eroe e la
 * fascia delle garanzie sono scritti qui e non delegati a `home-hero`/`benefits-strip`:
 * quei due componenti contengono ancora il copy dell'arredamento e non sono di questo
 * incarico (segnalato nel report).
 */
import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, shareReplay, switchMap } from 'rxjs';

import { CatalogApi } from '../../../core/api/catalog.service';
import { StoreApi } from '../../../core/api/store.service';
import type { Category, ProductListItem } from '../../../core/api/models';
import { formatMoney } from '../../../core/utils/money';
import { UiButton } from '../../../shared/ui';
import { CategoryShowcase } from '../components/category-showcase';
import { ProductGrid } from '../components/product-grid';
import { CatalogSeo, schemaPrice } from '../components/seo';
import { type ReviewHighlight, Testimonials } from '../components/testimonials';

const EMPTY_PRODUCTS: ProductListItem[] = [];
const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_HIGHLIGHTS: ReviewHighlight[] = [];

const STORE_NAME = 'Aurelia';
const HOME_TITLE = 'Aurelia — Borse in pelle, fatte per durare';
const HOME_DESCRIPTION =
  'Borse da donna in pelle conciata e cucita in Toscana: a mano, a spalla, tracolla, tote, clutch e mini. Le forme restano in catalogo per anni e si riparano in laboratorio. Spedizione assicurata gratuita sopra 300 €.';

/**
 * La linea a tiratura chiusa si riconosce dal campo `brand`, che nel catalogo porta la linea
 * («Aurelia Sartoria», «Aurelia Numerata»…). Se domani la linea cambia nome la sezione
 * semplicemente non compare: `@if` la protegge, niente pagina rotta.
 */
const NUMBERED_LINE = 'Numerata';

/** Giorni di recesso dichiarati in vetrina; `store_settings.returns_days` non è nel DTO. */
const RETURNS_DAYS = 30;

@Component({
  selector: 'app-home',
  imports: [CategoryShowcase, NgOptimizedImage, ProductGrid, RouterLink, Testimonials, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <!-- EROE: un'affermazione e due borse vere. L'immagine grande è la LCP: attributo
         priority e dimensioni esplicite, così lo spazio è riservato e la pagina non salta. -->
    <section class="container-page py-10 sm:py-14 lg:py-20">
      <div class="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div class="max-w-xl">
          <p class="eyebrow">Pelletteria femminile · Firenze</p>

          <h1 class="mt-5 text-4xl leading-[1.06] sm:text-5xl lg:text-6xl">
            Una borsa<br />si sceglie una volta.
          </h1>

          <p class="mt-6 max-w-prose text-base leading-relaxed text-muted sm:text-lg">
            Quattro laboratori fra Scandicci e Tolentino, concerie toscane che conosciamo per
            nome, pelli scelte a lotto. Le forme restano in catalogo per anni: cambiano i colori,
            non i modelli. E quando una borsa si consuma torna in laboratorio.
          </p>

          <div class="mt-8 flex flex-wrap gap-3">
            <ui-button size="lg" link="/catalogo">Vedi il catalogo</ui-button>
            <ui-button size="lg" variant="secondary" [link]="secondaryCta().link">
              {{ secondaryCta().label }}
            </ui-button>
          </div>

          <dl class="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-subtle pt-6">
            <div>
              <dt class="text-xs text-muted">Laboratori</dt>
              <dd class="mt-0.5 text-xl font-medium text-strong tabular">4</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">Cucito in Italia</dt>
              <dd class="mt-0.5 text-xl font-medium text-strong tabular">100%</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">Per decidere</dt>
              <dd class="mt-0.5 text-xl font-medium text-strong tabular">{{ returnsDays }} gg</dd>
            </div>
          </dl>
        </div>

        @if (heroPrimary(); as hero) {
          <div class="relative">
            <a
              [routerLink]="['/prodotto', hero.slug]"
              class="group block overflow-hidden rounded-2xl border border-subtle bg-surface-sunken focus-ring"
            >
              <img
                [ngSrc]="hero.imageUrl"
                [alt]="hero.imageAlt"
                width="800"
                height="800"
                priority
                class="aspect-4/5 w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
            </a>

            <p
              class="absolute top-4 right-4 rounded-full bg-surface-raised/90 px-3 py-1.5 text-xs font-medium text-strong shadow-sm backdrop-blur"
            >
              {{ hero.name }} · {{ money(hero.priceCents, hero.currency) }}
            </p>

            @if (heroSecondary(); as second) {
              <a
                [routerLink]="['/prodotto', second.slug]"
                class="absolute -bottom-8 -left-4 hidden w-44 overflow-hidden rounded-xl border border-subtle bg-surface-raised shadow-lg focus-ring sm:block lg:-left-10 lg:w-52"
              >
                <img
                  [ngSrc]="second.imageUrl"
                  [alt]="second.imageAlt"
                  width="400"
                  height="400"
                  class="aspect-square w-full object-cover"
                />
                <span class="block px-3 py-2">
                  <span class="block truncate text-xs font-medium text-strong">{{ second.name }}</span>
                  <span class="block text-xs text-muted tabular">
                    {{ money(second.priceCents, second.currency) }}
                  </span>
                </span>
              </a>
            }
          </div>
        }
      </div>
    </section>

    <!-- Garanzie: le quattro obiezioni che fermano un primo acquisto da 600 €. Senza icone,
         con la sopralinea editoriale: in questa fascia di prezzo il testo pesa più del pittogramma. -->
    <section class="container-page">
      <h2 class="sr-only">Spedizioni, resi, riparazioni e pagamenti</h2>
      <ul
        class="grid gap-px overflow-hidden rounded-xl border border-subtle bg-subtle sm:grid-cols-2 lg:grid-cols-4"
        role="list"
      >
        <li class="bg-surface-raised p-5">
          <p class="eyebrow">Spedizione</p>
          <p class="mt-2 text-sm font-medium text-strong">
            Assicurata e gratuita da {{ money(freeShippingThreshold() ?? 30000) }}
          </p>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            Corriere tracciato, consegna in 2-3 giorni lavorativi. Express in 24 ore.
          </p>
        </li>
        <li class="bg-surface-raised p-5">
          <p class="eyebrow">Resi</p>
          <p class="mt-2 text-sm font-medium text-strong">{{ returnsDays }} giorni per decidere</p>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            Reso gratuito nell'imballo originale, rimborso entro 5 giorni lavorativi.
          </p>
        </li>
        <li class="bg-surface-raised p-5">
          <p class="eyebrow">Riparazioni</p>
          <p class="mt-2 text-sm font-medium text-strong">Cuciture, fodere, ferramenta</p>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            Le rimette a posto lo stesso laboratorio che le ha cucite, anche dopo dieci anni.
          </p>
        </li>
        <li class="bg-surface-raised p-5">
          <p class="eyebrow">Pagamenti</p>
          <p class="mt-2 text-sm font-medium text-strong">Carta con 3D Secure</p>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            Nessun dato della carta transita o resta sui nostri server.
          </p>
        </li>
      </ul>
    </section>

    @if (featured().length) {
      <section class="container-page py-14 sm:py-20">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div class="max-w-xl">
            <p class="eyebrow">Selezione permanente</p>
            <h2 class="mt-3 text-2xl sm:text-3xl">Le forme che restano in catalogo</h2>
            <p class="mt-3 text-sm leading-relaxed text-muted">
              Nessuna di queste esce a fine stagione. Cambiano i colori dell'anno, la costruzione
              no: sono anche quelle che le clienti riordinano in un secondo colore.
            </p>
          </div>
          <a
            routerLink="/catalogo"
            class="text-sm font-medium text-brand underline decoration-1 underline-offset-4 transition-colors duration-150 hover:text-brand-hover focus-ring motion-reduce:transition-none"
          >
            Vedi tutto il catalogo
          </a>
        </div>

        <app-product-grid class="mt-8" [products]="featured()" [priorityCount]="0" />
      </section>
    }

    @if (numbered().length) {
      <section class="border-y border-subtle bg-surface-sunken py-14 sm:py-20">
        <div class="container-page">
          <div class="max-w-2xl">
            <p class="eyebrow">Serie numerata</p>
            <h2 class="mt-3 text-2xl sm:text-3xl">Quaranta esemplari, poi la forma esce</h2>
            <p class="mt-3 text-sm leading-relaxed text-muted">
              Ogni serie nasce da un lotto unico di pellame: quando il lotto finisce, finisce la
              serie. Il numero è inciso sul pezzo e nel cartoncino c'è il nome di chi l'ha cucito.
              Non le riproduciamo in un secondo colore.
            </p>
          </div>

          <app-product-grid class="mt-8" [products]="numbered()" [priorityCount]="0" />
        </div>
      </section>
    }

    @if (rootCategories().length) {
      <section class="container-page py-14 sm:py-20">
        <div class="max-w-xl">
          <p class="eyebrow">Forme</p>
          <h2 class="mt-3 text-2xl sm:text-3xl">Sei modi di portarla</h2>
          <p class="mt-3 text-sm leading-relaxed text-muted">
            La categoria non è un reparto: è come la borsa sta addosso. Si comincia da lì — a
            mano, a spalla, di traverso — e il colore viene dopo.
          </p>
        </div>

        <app-category-showcase class="mt-8" [categories]="rootCategories()" />
      </section>
    }

    @if (recent().length) {
      <section class="border-t border-subtle bg-surface-sunken py-14 sm:py-20">
        <div class="container-page">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="max-w-xl">
              <p class="eyebrow">Ultimi arrivi</p>
              <h2 class="mt-3 text-2xl sm:text-3xl">Uscite per ultime dal laboratorio</h2>
              <p class="mt-3 text-sm leading-relaxed text-muted">
                In ordine di consegna, non di stagione: entrano quando sono finite.
              </p>
            </div>
            <a
              routerLink="/catalogo"
              [queryParams]="{ sort: 'newest' }"
              class="text-sm font-medium text-brand underline decoration-1 underline-offset-4 transition-colors duration-150 hover:text-brand-hover focus-ring motion-reduce:transition-none"
            >
              Sfoglia per data d'arrivo
            </a>
          </div>

          <app-product-grid class="mt-8" [products]="recent()" />
        </div>
      </section>
    }

    @if (highlights().length) {
      <section class="container-page py-14 sm:py-20">
        <div class="max-w-xl">
          <p class="eyebrow">Dopo l'acquisto</p>
          <h2 class="mt-3 text-2xl sm:text-3xl">Cosa dicono dopo qualche mese</h2>
          <p class="mt-3 text-sm leading-relaxed text-muted">
            Recensioni verificate di chi ha comprato, difetti compresi: nessuna è stata
            sollecitata e nessuna è stata cancellata.
          </p>
        </div>

        <app-testimonials class="mt-8" [highlights]="highlights()" />
      </section>
    }

    <section class="container-page py-16 sm:py-24">
      <div class="rounded-2xl border border-subtle bg-brand-subtle p-8 sm:p-12">
        <p class="eyebrow">Come lavoriamo</p>
        <div class="mt-4 grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div class="max-w-2xl">
            <h2 class="text-2xl sm:text-3xl">Una borsa si ripara, non si sostituisce</h2>
            <p class="mt-3 text-sm leading-relaxed text-default">
              Cinghie, fodere, cuciture e ferramenta si rifanno tutti. Per questo dichiariamo il
              peso, le misure interne e il nome della concia: sono le informazioni che servono
              per tenere una borsa dieci anni, non per venderla in dieci minuti. I pezzi
              d'ingresso stanno sotto i 300 € e sono cuciti nello stesso laboratorio degli altri.
            </p>
          </div>
          <div class="flex flex-wrap gap-3 lg:justify-end">
            <ui-button size="lg" link="/catalogo">Vedi tutto il catalogo</ui-button>
            <ui-button size="lg" variant="secondary" [link]="secondaryCta().link">
              {{ secondaryCta().label }}
            </ui-button>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class HomePage {
  private readonly catalog = inject(CatalogApi);
  private readonly store = inject(StoreApi);
  private readonly seo = inject(CatalogSeo);

  protected readonly money = formatMoney;
  protected readonly returnsDays = RETURNS_DAYS;

  /** Condiviso fra griglia in evidenza, eroe e prova sociale: una sola richiesta. */
  private readonly featured$ = this.catalog.listProducts({ featured: true, size: 8 }).pipe(
    map((page) => page.items),
    catchError(() => of(EMPTY_PRODUCTS)),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  protected readonly featured = toSignal(this.featured$, { initialValue: EMPTY_PRODUCTS });

  private readonly newest = toSignal(
    this.catalog.listProducts({ sort: 'newest', size: 12 }).pipe(
      map((page) => page.items),
      catchError(() => of(EMPTY_PRODUCTS)),
    ),
    { initialValue: EMPTY_PRODUCTS },
  );

  private readonly categories = toSignal(
    this.catalog.categories().pipe(catchError(() => of(EMPTY_CATEGORIES))),
    { initialValue: EMPTY_CATEGORIES },
  );

  private readonly settings = toSignal(this.store.settings().pipe(catchError(() => of(null))), {
    initialValue: null,
  });

  /**
   * Le tre recensioni migliori fra i prodotti in evidenza. Due giri di richieste (prodotti,
   * poi le loro recensioni) perché il contratto non espone un endpoint «recensioni migliori»:
   * in SSR sono ~40 ms, e restano dati veri invece di frasi inventate.
   */
  protected readonly highlights = toSignal(
    this.featured$.pipe(
      switchMap((products) => {
        const rated = products
          .filter((product) => product.rating_count > 0)
          .sort(
            (a, b) => b.rating_avg - a.rating_avg || b.rating_count - a.rating_count,
          )
          .slice(0, 3);
        if (rated.length === 0) return of(EMPTY_HIGHLIGHTS);

        return forkJoin(
          rated.map((product) =>
            this.catalog.listReviews(product.slug, { size: 5 }).pipe(
              map((page) => {
                const best = [...page.items].sort(
                  (a, b) => b.rating - a.rating || Date.parse(b.created_at) - Date.parse(a.created_at),
                )[0];
                return best ? [{ review: best, product }] : [];
              }),
              catchError(() => of([] as ReviewHighlight[])),
            ),
          ),
        ).pipe(map((chunks) => chunks.flat()));
      }),
      catchError(() => of(EMPTY_HIGHLIGHTS)),
    ),
    { initialValue: EMPTY_HIGHLIGHTS },
  );

  /** Edizioni a tiratura chiusa: la scarsità ha una sezione sua, non un badge in griglia. */
  protected readonly numbered = computed(() =>
    this.newest()
      .filter((product) => product.brand?.includes(NUMBERED_LINE))
      .slice(0, 4),
  );

  /** Novità senza le numerate: altrimenti gli stessi due pezzi compaiono due volte. */
  protected readonly recent = computed(() =>
    this.newest()
      .filter((product) => !product.brand?.includes(NUMBERED_LINE))
      .slice(0, 8),
  );

  protected readonly rootCategories = computed(() =>
    this.categories()
      .filter((category) => category.parent_id === null)
      .sort((a, b) => a.position - b.position),
  );

  protected readonly freeShippingThreshold = computed(
    () => this.settings()?.free_shipping_threshold_cents ?? null,
  );

  /** L'eroe mostra i due prodotti in evidenza più costosi: sono i più fotogenici. */
  private readonly heroProducts = computed(() =>
    [...this.featured()]
      .sort((a, b) => b.price_cents - a.price_cents)
      .filter((product): product is ProductListItem & { image_url: string } => !!product.image_url)
      .slice(0, 2)
      .map((product) => ({
        slug: product.slug,
        name: product.name,
        priceCents: product.price_cents,
        currency: product.currency,
        imageUrl: product.image_url,
        imageAlt: product.image_alt ?? product.name,
      })),
  );

  protected readonly heroPrimary = computed(() => this.heroProducts()[0] ?? null);
  protected readonly heroSecondary = computed(() => this.heroProducts()[1] ?? null);

  /**
   * Seconda CTA: la categoria più fornita, così il link non è mai un vicolo cieco.
   * «Borse a mano» e non «Sfoglia a mano»: i nomi di categoria qui sono modi di portarla,
   * e da soli non stanno in piedi in una frase.
   */
  protected readonly secondaryCta = computed<{ label: string; link: string | unknown[] }>(() => {
    const richest = [...this.rootCategories()].sort(
      (a, b) => b.product_count - a.product_count,
    )[0];
    return richest
      ? { label: `Borse ${richest.name.toLowerCase()}`, link: ['/catalogo', richest.slug] }
      : { label: 'Tutte le forme', link: '/catalogo' };
  });

  constructor() {
    effect(() => {
      const hero = this.heroPrimary();
      this.seo.apply({
        title: HOME_TITLE,
        description: HOME_DESCRIPTION,
        path: '/',
        type: 'website',
        imageUrl: hero?.imageUrl ?? null,
        imageAlt: hero?.imageAlt ?? `${STORE_NAME} — borse in pelle`,
        jsonLd: this.jsonLd(),
      });
    });

    inject(DestroyRef).onDestroy(() => this.seo.reset());
  }

  /**
   * `WebSite` con l'azione di ricerca (la sitelinks searchbox di Google) più un `ItemList`
   * dei prodotti in evidenza, che dà a Google i nomi e i prezzi già dalla home.
   */
  private jsonLd(): Record<string, unknown>[] {
    const blocks: Record<string, unknown>[] = [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: STORE_NAME,
        description: HOME_DESCRIPTION,
        url: this.seo.url('/'),
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${this.seo.url('/catalogo')}?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
    ];

    const products = this.featured();
    if (products.length) {
      blocks.push({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Borse in evidenza',
        itemListElement: products.map((product, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: this.seo.url(`/prodotto/${product.slug}`),
          name: product.name,
          image: product.image_url ?? undefined,
          offers: {
            '@type': 'Offer',
            priceCurrency: product.currency,
            price: schemaPrice(product.price_cents),
            availability: product.in_stock
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          },
        })),
      });
    }

    return blocks;
  }
}
