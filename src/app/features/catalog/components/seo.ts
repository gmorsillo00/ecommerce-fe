/**
 * SEO delle pagine di vitrina (home, catalogo, scheda prodotto).
 *
 * È il motivo per cui l'SSR è attivo: senza questi tag nell'HTML **servito dal server**
 * Google non vede né il titolo giusto, né la descrizione, né il prezzo.
 *
 * Cosa fa e perché in questo modo:
 *
 * 1. **`Title` e `Meta`** di `@angular/platform-browser` funzionano identici su server e
 *    browser (agiscono sul `Document` iniettato), quindi non serve nessun ramo `isBrowser`.
 * 2. **`canonical` e `application/ld+json`** non sono `<meta>`: il compilatore Angular
 *    rimuove gli `<script>` dai template, quindi gli elementi vengono creati sul `DOCUMENT`.
 *    Sul server il documento viene serializzato dopo la stabilizzazione ⇒ i tag finiscono
 *    davvero nell'HTML della risposta.
 * 3. **URL assolute**: sul server l'origine si legge da `REQUEST` (fornito da `@angular/ssr`),
 *    nel browser da `location.origin`. Se nessuna delle due è disponibile si emette un
 *    percorso relativo — un canonical relativo è valido, un canonical sbagliato no.
 * 4. Gli elementi creati qui sono marcati `data-seo`: `reset()` rimuove solo i propri,
 *    senza toccare quelli scritti a mano in `index.html`.
 */
import { isPlatformBrowser } from '@angular/common';
import { DOCUMENT, Injectable, PLATFORM_ID, REQUEST, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

/** Descrizione SEO di una pagina. Tutto quello che serve, niente di più. */
export interface PageSeo {
  title: string;
  description: string;
  /** Percorso canonico con la query significativa (`/catalogo/tessili`). */
  path: string;
  /** `website` per home e catalogo, `product` per la scheda. */
  type?: 'website' | 'product';
  imageUrl?: string | null;
  imageAlt?: string | null;
  /** `true` per liste filtrate/paginate: contenuto duplicato che non va indicizzato. */
  noindex?: boolean;
  /** Dati strutturati: un oggetto per `<script type="application/ld+json">`. */
  jsonLd?: readonly Record<string, unknown>[];
}

const SITE_NAME = 'Aurelia';

@Injectable({ providedIn: 'root' })
export class CatalogSeo {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly request = inject(REQUEST, { optional: true });
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /** Applica tutto in una volta: titolo, meta, Open Graph, canonical, dati strutturati. */
  apply(seo: PageSeo): void {
    const absolute = this.absolute(seo.path);
    const image = seo.imageUrl ? this.absolute(seo.imageUrl) : null;

    this.title.setTitle(seo.title);

    this.setName('description', seo.description);
    this.setName('robots', seo.noindex ? 'noindex, follow' : 'index, follow');

    this.setProperty('og:site_name', SITE_NAME);
    this.setProperty('og:locale', 'it_IT');
    this.setProperty('og:type', seo.type ?? 'website');
    this.setProperty('og:title', seo.title);
    this.setProperty('og:description', seo.description);
    this.setProperty('og:url', absolute);
    this.setProperty('og:image', image);
    this.setProperty('og:image:alt', image ? (seo.imageAlt ?? seo.title) : null);

    this.setName('twitter:card', image ? 'summary_large_image' : 'summary');
    this.setName('twitter:title', seo.title);
    this.setName('twitter:description', seo.description);
    this.setName('twitter:image', image);

    this.setCanonical(absolute);
    this.setJsonLd(seo.jsonLd ?? []);
  }

  /**
   * Percorso → URL assoluta, quando l'origine è conoscibile.
   * Serve alle pagine per i dati strutturati: schema.org vuole URL assolute, e un `@id`
   * relativo vale meno di niente.
   */
  url(path: string): string {
    return this.absolute(path);
  }

  /**
   * Rimuove canonical e dati strutturati creati da questo servizio.
   * Le pagine lo chiamano alla distruzione: uscendo da una scheda prodotto non deve
   * restare in testa un `Product` che non c'entra più nulla.
   */
  reset(): void {
    for (const element of this.owned()) element.remove();
  }

  // ── Interno ──────────────────────────────────────────────────────────────

  private setName(name: string, content: string | null): void {
    if (content) this.meta.updateTag({ name, content });
    else this.meta.removeTag(`name="${name}"`);
  }

  private setProperty(property: string, content: string | null): void {
    if (content) this.meta.updateTag({ property, content }, `property="${property}"`);
    else this.meta.removeTag(`property="${property}"`);
  }

  private setCanonical(href: string): void {
    const head = this.document.head;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      link.setAttribute('data-seo', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  /**
   * Riscrive l'insieme completo degli `ld+json`: rigenerarli è banale, mantenere in vita
   * una diff fra due elenchi di dati strutturati non lo è.
   */
  private setJsonLd(blocks: readonly Record<string, unknown>[]): void {
    for (const element of this.owned('script[data-seo="ld"]')) element.remove();
    for (const block of blocks) {
      const script = this.document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('data-seo', 'ld');
      script.textContent = JSON.stringify(block);
      this.document.head.appendChild(script);
    }
  }

  private owned(selector = '[data-seo]'): Element[] {
    return Array.from(this.document.head.querySelectorAll(selector));
  }

  /** Percorso → URL assoluta, quando l'origine è conoscibile. */
  private absolute(pathOrUrl: string): string {
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
    const origin = this.origin();
    if (!origin) return pathOrUrl;
    return `${origin}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
  }

  private origin(): string | null {
    if (this.isBrowser) return this.document.location.origin;
    const url = this.request?.url;
    if (!url) return null;
    try {
      return new URL(url).origin;
    } catch {
      return null;
    }
  }
}

/** Taglia una descrizione alla lunghezza utile per uno snippet, senza spezzare le parole. */
export function seoDescription(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 60 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\s]+$/, '')}…`;
}

/** Centesimi → stringa decimale per schema.org (`7900` → `"79.00"`). Mai virgola. */
export function schemaPrice(cents: number): string {
  return (cents / 100).toFixed(2);
}
