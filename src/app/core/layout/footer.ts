/**
 * Piè di pagina.
 *
 * Non è decorazione: in un negozio online è dove si cercano contatti, spese di spedizione,
 * condizioni di reso e partita IVA. Le informazioni che cambiano (nome, email di supporto,
 * soglia di spedizione gratuita) arrivano da `/store/settings`, non sono scritte a mano.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import { CatalogApi } from '../api/catalog.service';
import { StoreApi } from '../api/store.service';
import type { Category } from '../api/models';
import { formatMoney } from '../utils/money';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mt-16 block border-t border-subtle bg-surface' },
  template: `
    <div class="container-page py-12">
      <div class="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
        <!-- Identità -->
        <div>
          <a
            routerLink="/"
            class="flex items-center gap-2 rounded-md focus-ring"
          >
            <span class="inline-flex size-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-on-brand" aria-hidden="true">A</span>
            <span class="text-lg font-semibold tracking-tight text-strong">{{ storeName() }}</span>
          </a>
          <p class="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            Borse in pelle conciata e cucita in Toscana. Poche forme, tenute in catalogo per
            anni, che si riparano invece di sostituirle.
          </p>
          @if (freeShippingThreshold(); as threshold) {
            <p class="mt-3 text-sm text-default">
              Spedizione assicurata gratuita da <strong>{{ money(threshold) }}</strong>.
            </p>
          }
        </div>

        <!-- Categorie -->
        <nav aria-labelledby="footer-shop">
          <h2 id="footer-shop" class="text-sm font-semibold text-default">Le forme</h2>
          <ul class="mt-4 space-y-2.5">
            <li>
              <a routerLink="/catalogo" class="text-sm text-muted transition hover:text-brand focus-ring">
                Tutto il catalogo
              </a>
            </li>
            @for (category of categories(); track category.slug) {
              <li>
                <a
                  [routerLink]="['/catalogo', category.slug]"
                  class="text-sm text-muted transition hover:text-brand focus-ring"
                >
                  {{ category.name }}
                </a>
              </li>
            }
            <li>
              <a routerLink="/catalogo" [queryParams]="{ sort: 'best_selling' }" class="text-sm text-muted transition hover:text-brand focus-ring">
                Le più scelte
              </a>
            </li>
          </ul>
        </nav>

        <!-- Servizio clienti -->
        <nav aria-labelledby="footer-help">
          <h2 id="footer-help" class="text-sm font-semibold text-default">Assistenza</h2>
          <ul class="mt-4 space-y-2.5">
            <li>
              <a routerLink="/account/ordini" class="text-sm text-muted transition hover:text-brand focus-ring">
                Stato del mio ordine
              </a>
            </li>
            <li>
              <a routerLink="/account/indirizzi" class="text-sm text-muted transition hover:text-brand focus-ring">
                I miei indirizzi
              </a>
            </li>
            <li>
              <a
                [href]="mailto('Spedizioni e resi')"
                class="text-sm text-muted transition hover:text-brand focus-ring"
              >
                Spedizioni e resi
              </a>
            </li>
            <li>
              <a
                [href]="mailto('Riparazione e cura della pelle')"
                class="text-sm text-muted transition hover:text-brand focus-ring"
              >
                Riparazioni e cura della pelle
              </a>
            </li>
            <li>
              <a
                [href]="mailto('Ho una domanda')"
                class="text-sm text-muted transition hover:text-brand focus-ring"
              >
                Una domanda prima di ordinare
              </a>
            </li>
          </ul>
        </nav>

        <!-- Contatti -->
        <div>
          <h2 class="text-sm font-semibold text-default">Contatti</h2>
          <ul class="mt-4 space-y-2.5 text-sm text-muted">
            <li>
              <a
                [href]="'mailto:' + supportEmail()"
                class="transition hover:text-brand focus-ring"
              >
                {{ supportEmail() }}
              </a>
            </li>
            <li>Lunedì–venerdì, 9:00–18:00</li>
            <li>Via dei Servi 34, 50122 Firenze</li>
            <li>Laboratorio: Scandicci (FI), su appuntamento</li>
          </ul>

          <p class="mt-4 text-xs leading-relaxed text-muted">
            Pagamenti con carta e 3D Secure. Nessun dato della carta transita dai nostri server.
          </p>
        </div>
      </div>

      <div class="mt-10 flex flex-col gap-3 border-t border-subtle pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© {{ year }} {{ storeName() }} · P. IVA 00000000000 · Tutti i diritti riservati.</p>
        <!-- Nessun link finto: le pagine legali non esistono ancora e un 404 nel footer è
             peggio di un contatto diretto. -->
        <p>
          Condizioni di vendita, informativa privacy e cookie policy:
          <a
            [href]="mailto('Richiesta documenti')"
            class="transition hover:text-brand focus-ring"
          >
            richiedile a {{ supportEmail() }}</a
          >.
        </p>
      </div>
    </div>
  `,
})
export class Footer {
  private readonly storeApi = inject(StoreApi);
  private readonly catalog = inject(CatalogApi);

  protected readonly year = new Date().getFullYear();
  protected readonly money = formatMoney;

  private readonly settings = toSignal(this.storeApi.settings().pipe(catchError(() => of(null))), {
    initialValue: null,
  });

  protected readonly storeName = computed(() => this.settings()?.store_name ?? 'Aurelia');
  protected readonly supportEmail = computed(
    () => this.settings()?.support_email ?? 'clienti@aurelia.test',
  );
  protected readonly freeShippingThreshold = computed(
    () => this.settings()?.free_shipping_threshold_cents ?? null,
  );

  private readonly allCategories = toSignal(
    this.catalog.categories().pipe(catchError(() => of<Category[]>([]))),
    { initialValue: [] as Category[] },
  );

  /** Prime sei categorie radice: un elenco di venti voci nel footer non lo legge nessuno. */
  protected readonly categories = computed(() =>
    this.allCategories()
      .filter((category) => category.parent_id === null)
      .sort((a, b) => a.position - b.position)
      .slice(0, 6),
  );

  /** `mailto:` con oggetto precompilato: chi scrive non deve inventarselo. */
  protected mailto(subject: string): string {
    return `mailto:${this.supportEmail()}?subject=${encodeURIComponent(subject)}`;
  }
}
