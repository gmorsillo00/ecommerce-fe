/**
 * Catalogo lato operatore: ricerca, stato di pubblicazione, giacenze.
 *
 * Le due azioni che servono ogni giorno sono qui dentro, senza cambiare pagina:
 * - **giacenza di una variante in linea**: si apre la riga, si scrive il nuovo `stock_on_hand`
 *   e si salva. Il campo chiede la *giacenza fisica*, non il disponibile: il disponibile è
 *   `giacenza − riservato` e lo calcola il backend, che è l'unico a sapere quante unità sono
 *   impegnate in carrelli e ordini non ancora evasi. Accanto si mostra il disponibile attuale
 *   come riferimento;
 * - **attiva/disattiva**: `DELETE` sul prodotto è una disattivazione logica
 *   (`is_active = false`), non una cancellazione — gli ordini passati devono continuare a
 *   esistere. Si riattiva con un `PATCH`.
 *
 * Le varianti non sono nella lista admin (`AdminProductListItem` non le porta): si leggono dal
 * dettaglio pubblico del prodotto, che le espone con il disponibile aggiornato.
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { routeParam } from '../../../core/utils/route-input';
import type { Observable } from 'rxjs';

import { AdminApi } from '../../../core/api/admin.service';
import { CatalogApi } from '../../../core/api/catalog.service';
import type {
  AdminProductListItem,
  AdminProductsQuery,
  Page,
  Uuid,
  Variant,
} from '../../../core/api/models';
import { ToastStore } from '../../../core/state/toast.store';
import { debouncedSignal, formatDateShort, formatMoney, toApiError } from '../../../core/utils';
import {
  UiBadge,
  UiButton,
  UiInput,
  UiPagination,
  UiSelect,
  UiSpinner,
  UiTable,
  type UiSelectOption,
  type UiTableColumn,
} from '../../../shared/ui';
import { AdminStore } from '../admin.store';

const PAGE_SIZE = 20;

const COLUMNS: readonly UiTableColumn[] = [
  { key: 'image', label: '', width: '3.5rem' },
  { key: 'name', label: 'Prodotto' },
  { key: 'category', label: 'Categoria', hideBelow: 'md' },
  { key: 'price', label: 'Prezzo', align: 'right' },
  { key: 'variants', label: 'Var.', align: 'right', hideBelow: 'sm' },
  { key: 'stock', label: 'Giacenza', align: 'right' },
  { key: 'state', label: 'Stato' },
  { key: 'actions', label: '', align: 'right' },
];

const ACTIVE_OPTIONS: readonly UiSelectOption[] = [
  { value: 'true', label: 'Solo attivi' },
  { value: 'false', label: 'Solo disattivati' },
];

const EMPTY_PAGE: Page<AdminProductListItem> = {
  items: [],
  page: 1,
  size: PAGE_SIZE,
  total: 0,
  pages: 0,
};

@Component({
  selector: 'app-admin-products',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    UiBadge,
    UiButton,
    UiInput,
    UiPagination,
    UiSelect,
    UiSpinner,
    UiTable,
  ],
  host: { class: 'block' },
  template: `
    <div class="flex flex-wrap items-end gap-2">
      <ui-input
        class="min-w-56 flex-1"
        size="sm"
        label="Cerca"
        labelHidden
        placeholder="Nome o descrizione del prodotto"
        inputmode="search"
        withPrefix
        [(value)]="search"
      >
        <svg
          slot="prefix"
          class="size-4"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" />
        </svg>
      </ui-input>

      <ui-select
        class="w-48"
        size="sm"
        label="Pubblicazione"
        labelHidden
        placeholder="Attivi e disattivati"
        [options]="activeOptions"
        [(value)]="activeFilter"
      />
    </div>

    <p class="mt-2 text-xs text-muted tabular">
      {{ result().total }} {{ result().total === 1 ? 'prodotto' : 'prodotti' }}
      @if (store.lowStock().length > 0) {
        · <span class="text-warning">{{ store.lowStock().length }} varianti sotto soglia</span>
      }
    </p>

    <ui-table
      class="mt-3"
      density="compact"
      caption="Prodotti con prezzo, numero di varianti, giacenza totale e stato"
      [columns]="columns"
      [loading]="loading() && result().items.length === 0"
      [empty]="!loading() && result().items.length === 0"
      emptyTitle="Nessun prodotto"
      emptyMessage="Prova a cambiare la ricerca o il filtro di pubblicazione."
    >
      @for (product of result().items; track product.id) {
        <tr [class]="loading() ? 'opacity-60 transition-opacity duration-200' : ''">
          <td>
            <span
              class="block size-9 overflow-hidden rounded-md border border-subtle bg-surface-sunken"
            >
              @if (product.image_url) {
                <img
                  [src]="product.image_url"
                  alt=""
                  class="size-full object-cover"
                  width="36"
                  height="36"
                  loading="lazy"
                  decoding="async"
                />
              }
            </span>
          </td>
          <td>
            <a
              [routerLink]="['/prodotto', product.slug]"
              class="block max-w-64 truncate font-medium text-strong hover:text-brand focus-ring"
              >{{ product.name }}</a
            >
            <span class="block max-w-64 truncate text-xs text-muted">
              {{ product.slug }} · agg. {{ updated(product.updated_at) }}
            </span>
          </td>
          <td class="hidden text-muted md:table-cell">{{ product.category_name ?? '—' }}</td>
          <td class="text-right tabular">{{ money(product.price_cents) }}</td>
          <td class="hidden text-right tabular sm:table-cell">{{ product.variant_count }}</td>
          <td [class]="stockClasses(product)">{{ product.total_stock }}</td>
          <td>
            @if (product.is_active) {
              <ui-badge tone="success" size="sm">Attivo</ui-badge>
            } @else {
              <ui-badge tone="neutral" size="sm">Disattivato</ui-badge>
            }
          </td>
          <td class="text-right whitespace-nowrap">
            <ui-button
              size="sm"
              variant="ghost"
              [attr.aria-expanded]="expandedId() === product.id"
              (click)="toggle(product)"
            >
              {{ expandedId() === product.id ? 'Chiudi' : 'Varianti' }}
            </ui-button>
            <ui-button
              size="sm"
              variant="ghost"
              [loading]="togglingId() === product.id"
              (click)="toggleActive(product)"
            >
              {{ product.is_active ? 'Disattiva' : 'Attiva' }}
            </ui-button>
          </td>
        </tr>

        @if (expandedId() === product.id) {
          <tr class="bg-surface-sunken/60">
            <td [attr.colspan]="columns.length" class="px-3 py-3">
              @if (variantsLoading()) {
                <p class="flex items-center gap-2 text-sm text-muted">
                  <ui-spinner size="sm" /> Carico le varianti…
                </p>
              } @else if (variantsError()) {
                <p class="text-sm text-danger">{{ variantsError() }}</p>
              } @else if (variants().length === 0) {
                <p class="text-sm text-muted">Nessuna variante attiva su questo prodotto.</p>
              } @else {
                <p class="text-xs font-medium tracking-wide text-muted uppercase">
                  Giacenza per variante
                </p>
                <ul class="mt-2 space-y-2">
                  @for (variant of variants(); track variant.id) {
                    <li class="flex flex-wrap items-end justify-between gap-3">
                      <span class="min-w-0">
                        <span class="block truncate text-sm font-medium text-strong">{{
                          variant.name
                        }}</span>
                        <span class="block truncate text-xs text-muted">
                          {{ variant.sku }} · {{ money(variant.price_cents) }} · disponibile
                          <span [class]="variant.available_qty === 0 ? 'text-danger' : ''">{{
                            variant.available_qty
                          }}</span>
                          @if (variant.is_low_stock) {
                            <span class="text-warning">· sotto soglia</span>
                          }
                        </span>
                      </span>

                      <span class="flex items-end gap-2">
                        <ui-input
                          class="w-32"
                          size="sm"
                          type="number"
                          min="0"
                          step="1"
                          inputmode="numeric"
                          label="Giacenza"
                          [id]="'stock-' + variant.id"
                          [value]="draft(variant)"
                          (valueChange)="setDraft(variant.id, $event)"
                        />
                        <ui-button
                          size="sm"
                          variant="secondary"
                          [disabled]="!canSave(variant)"
                          [loading]="savingVariantId() === variant.id"
                          (click)="saveStock(variant)"
                        >
                          Salva
                        </ui-button>
                      </span>
                    </li>
                  }
                </ul>
                <p class="mt-2 text-xs text-muted">
                  La giacenza è il magazzino fisico. Il disponibile che vede il cliente è la
                  giacenza meno le unità riservate da carrelli e ordini non ancora evasi.
                </p>
              }
            </td>
          </tr>
        }
      }
    </ui-table>

    @if (result().total > result().size) {
      <div class="mt-3">
        <ui-pagination
          [page]="page()"
          [total]="result().total"
          [pageSize]="result().size"
          (pageChange)="page.set($event)"
        />
      </div>
    }
  `,
})
export class AdminProductsPage {
  private readonly api = inject(AdminApi);
  private readonly catalog = inject(CatalogApi);
  private readonly toasts = inject(ToastStore);

  protected readonly store = inject(AdminStore);
  protected readonly columns = COLUMNS;
  protected readonly activeOptions = ACTIVE_OPTIONS;

  /** Link profondo dalla dashboard: `/admin/prodotti?q=Plaid in lana merino`. */
  readonly qParam = input('', { alias: 'q', transform: routeParam });

  protected readonly search = linkedSignal(() => this.qParam());
  protected readonly activeFilter = signal('');
  protected readonly expandedId = signal<Uuid | null>(null);
  protected readonly togglingId = signal<Uuid | null>(null);
  protected readonly savingVariantId = signal<Uuid | null>(null);

  private readonly drafts = signal<Record<Uuid, string>>({});
  /** Varianti aggiornate dall'ultimo salvataggio, sovrapposte a quelle caricate. */
  private readonly patchedVariants = signal<Record<Uuid, Variant>>({});
  private readonly debouncedSearch = debouncedSignal(this.search, 300);

  protected readonly page = linkedSignal<string, number>({
    source: () => `${this.debouncedSearch()}|${this.activeFilter()}`,
    computation: () => 1,
  });

  private readonly query = computed<AdminProductsQuery>(() => {
    const term = this.debouncedSearch().trim();
    const active = this.activeFilter();
    return {
      page: this.page(),
      size: PAGE_SIZE,
      q: term || undefined,
      is_active: active === '' ? undefined : active === 'true',
    };
  });

  private readonly productsRes = rxResource({
    params: () => this.query(),
    stream: ({ params }) => this.api.listProducts(params),
    defaultValue: EMPTY_PAGE,
  });

  protected readonly result = computed(() => this.productsRes.value());
  protected readonly loading = this.productsRes.isLoading;

  /** Slug del prodotto aperto: `undefined` ⇒ la risorsa non parte. */
  private readonly expandedSlug = computed(() => {
    const id = this.expandedId();
    if (id === null) return undefined;
    return this.result().items.find((product) => product.id === id)?.slug;
  });

  private readonly detailRes = rxResource({
    params: () => this.expandedSlug(),
    stream: ({ params }) => this.catalog.getProduct(params),
  });

  protected readonly variantsLoading = this.detailRes.isLoading;

  protected readonly variantsError = computed(() => {
    const error = this.detailRes.error();
    if (!error) return null;
    const info = toApiError(error);
    // Il dettaglio pubblico non serve i prodotti disattivati: va detto, non lasciato in bianco.
    if (info.status === 404) {
      return 'Il dettaglio pubblico non è disponibile per un prodotto disattivato: riattivalo per gestirne le giacenze.';
    }
    return info.message;
  });

  protected readonly variants = computed<Variant[]>(() => {
    if (!this.detailRes.hasValue()) return [];
    const patched = this.patchedVariants();
    return this.detailRes.value().variants.map((variant) => patched[variant.id] ?? variant);
  });

  protected money(cents: number): string {
    return formatMoney(cents);
  }

  protected updated(iso: string): string {
    return formatDateShort(iso);
  }

  protected stockClasses(product: AdminProductListItem): string {
    const tone =
      product.total_stock === 0 ? 'text-danger' : product.total_stock < 10 ? 'text-warning' : '';
    return `text-right font-medium tabular ${tone}`;
  }

  protected toggle(product: AdminProductListItem): void {
    this.expandedId.set(this.expandedId() === product.id ? null : product.id);
  }

  protected draft(variant: Variant): string {
    const value = this.drafts()[variant.id];
    return value ?? '';
  }

  protected setDraft(variantId: Uuid, value: string): void {
    this.drafts.update((drafts) => ({ ...drafts, [variantId]: value }));
  }

  protected canSave(variant: Variant): boolean {
    const raw = this.draft(variant).trim();
    if (!raw) return false;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 && this.savingVariantId() === null;
  }

  protected saveStock(variant: Variant): void {
    if (!this.canSave(variant)) return;
    const value = Number(this.draft(variant).trim());
    this.savingVariantId.set(variant.id);

    this.api.updateVariantStock(variant.id, { stock_on_hand: value }).subscribe({
      next: (updated) => {
        this.savingVariantId.set(null);
        this.patchedVariants.update((map) => ({ ...map, [updated.id]: updated }));
        this.drafts.update((drafts) => {
          const next = { ...drafts };
          delete next[variant.id];
          return next;
        });
        this.toasts.success(
          'Giacenza aggiornata',
          `${updated.sku}: disponibili ${updated.available_qty}.`,
        );
        // La giacenza totale della riga e il riquadro «scorte basse» ora sono vecchi.
        this.productsRes.reload();
        this.store.reloadOperations();
      },
      error: (error: unknown) => {
        this.savingVariantId.set(null);
        this.toasts.error('Giacenza non aggiornata', toApiError(error).message);
      },
    });
  }

  protected toggleActive(product: AdminProductListItem): void {
    if (this.togglingId() !== null) return;
    this.togglingId.set(product.id);

    // Due firme diverse (`void` e `ProductDetail`): qui interessa solo l'esito.
    const request: Observable<unknown> = product.is_active
      ? this.api.deactivateProduct(product.id)
      : this.api.updateProduct(product.id, { is_active: true });

    request.subscribe({
      next: () => {
        this.togglingId.set(null);
        this.toasts.success(
          product.is_active ? 'Prodotto disattivato' : 'Prodotto attivato',
          product.is_active
            ? `${product.name} non è più in vendita. Gli ordini passati non cambiano.`
            : `${product.name} è di nuovo in catalogo.`,
        );
        this.productsRes.reload();
      },
      error: (error: unknown) => {
        this.togglingId.set(null);
        this.toasts.error('Operazione non riuscita', toApiError(error).message);
      },
    });
  }
}
