/**
 * Pagina 404.
 *
 * Un vicolo cieco fa perdere una visita: qui si offre subito una via d'uscita utile —
 * ricerca, categorie reali prese dal catalogo, ritorno alla home.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import { CatalogApi } from '../api/catalog.service';
import type { Category } from '../api/models';
import { SearchBox } from '../layout/search-box';
import { UiButton } from '../../shared/ui/button';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, SearchBox, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section class="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center sm:px-6">
      <p class="text-sm font-semibold tracking-widest text-brand uppercase">Errore 404</p>

      <h1 class="mt-4 text-4xl font-semibold tracking-tight text-default sm:text-5xl">
        Questa pagina non c'è
      </h1>

      <p class="mt-4 max-w-md text-base text-muted">
        Forse il prodotto è stato ritirato, o l'indirizzo ha un carattere di troppo. Nel dubbio,
        prova a cercare quello che ti serve.
      </p>

      <div class="mt-8 w-full max-w-md">
        <app-search-box placeholder="Cerca un prodotto o una categoria…" />
      </div>

      <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
        <ui-button link="/" size="lg">Torna alla home</ui-button>
        <ui-button link="/catalogo" size="lg" variant="secondary">Sfoglia il catalogo</ui-button>
      </div>

      @if (categories().length) {
        <div class="mt-12 w-full border-t border-subtle pt-8">
          <h2 class="text-sm font-semibold text-default">Riparti da una categoria</h2>
          <ul class="mt-4 flex flex-wrap justify-center gap-2">
            @for (category of categories(); track category.slug) {
              <li>
                <a
                  [routerLink]="['/catalogo', category.slug]"
                  class="inline-flex items-center gap-2 rounded-full border border-subtle px-4 py-2 text-sm text-default transition hover:bg-surface-sunken hover:text-brand focus-ring"
                >
                  {{ category.name }}
                  <span class="text-xs text-muted">{{ category.product_count }}</span>
                </a>
              </li>
            }
          </ul>
        </div>
      }
    </section>
  `,
})
export class NotFoundPage {
  private readonly catalog = inject(CatalogApi);

  private readonly allCategories = toSignal(
    this.catalog.categories().pipe(catchError(() => of<Category[]>([]))),
    { initialValue: [] as Category[] },
  );

  protected readonly categories = computed(() =>
    this.allCategories()
      .filter((category) => category.parent_id === null)
      .sort((a, b) => a.position - b.position)
      .slice(0, 8),
  );
}
