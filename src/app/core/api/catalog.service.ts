/**
 * Catalogo pubblico: categorie, prodotti, ricerca, recensioni.
 * Tutte chiamate GET senza autenticazione ⇒ SSR-friendly e cacheabili.
 */
import { Injectable } from '@angular/core';
import { Observable, catchError, map, shareReplay, throwError } from 'rxjs';

import { BaseApi } from './base-api.service';
import type {
  Category,
  ItemsResponse,
  Page,
  PaginationQuery,
  ProductDetail,
  ProductListItem,
  ProductListQuery,
  Review,
  ReviewInput,
  SuggestResponse,
} from './models';
import { silentErrors } from '../utils/http-context';

@Injectable({ providedIn: 'root' })
export class CatalogApi extends BaseApi {
  private categoriesCache: Observable<Category[]> | null = null;

  /** `GET /api/v1/categories` — albero piatto con `parent_id`. */
  listCategories(): Observable<ItemsResponse<Category>> {
    return this.http.get<ItemsResponse<Category>>(this.url('/categories'));
  }

  /**
   * Categorie memoizzate: le usano header, footer e filtri del catalogo.
   * Una sola richiesta per applicazione (e una sola voce nella transfer cache).
   */
  categories(): Observable<Category[]> {
    if (!this.categoriesCache) {
      this.categoriesCache = this.listCategories().pipe(
        map((response) => response.items),
        shareReplay({ bufferSize: 1, refCount: false }),
        catchError((error: unknown) => {
          this.categoriesCache = null;
          return throwError(() => error);
        }),
      );
    }
    return this.categoriesCache;
  }

  /** `GET /api/v1/products` */
  listProducts(query?: ProductListQuery): Observable<Page<ProductListItem>> {
    return this.http.get<Page<ProductListItem>>(this.url('/products'), {
      params: this.params(query as Record<string, string | number | boolean | undefined>),
    });
  }

  /** `GET /api/v1/products/{slug}` — 404 se il prodotto è inattivo o inesistente. */
  getProduct(slug: string): Observable<ProductDetail> {
    return this.http.get<ProductDetail>(this.url(`/products/${encodeURIComponent(slug)}`));
  }

  /**
   * `GET /api/v1/search/suggest?q=` — massimo 5 prodotti e 3 categorie.
   * Silenziosa: un suggerimento che non arriva non merita un avviso a schermo.
   */
  suggest(q: string): Observable<SuggestResponse> {
    return this.http.get<SuggestResponse>(this.url('/search/suggest'), {
      params: this.params({ q }),
      context: silentErrors(),
    });
  }

  /** `GET /api/v1/products/{slug}/reviews` */
  listReviews(slug: string, query?: PaginationQuery): Observable<Page<Review>> {
    return this.http.get<Page<Review>>(this.url(`/products/${encodeURIComponent(slug)}/reviews`), {
      params: this.params(query as Record<string, number | undefined>),
    });
  }

  /** `POST /api/v1/products/{slug}/reviews` 🔒 cliente — 409 se ha già recensito. */
  createReview(slug: string, input: ReviewInput): Observable<Review> {
    return this.http.post<Review>(this.url(`/products/${encodeURIComponent(slug)}/reviews`), input);
  }
}
