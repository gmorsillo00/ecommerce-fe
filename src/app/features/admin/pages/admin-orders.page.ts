/**
 * Tabella degli ordini: la schermata su cui si lavora tutto il giorno.
 *
 * Tutto è **server-side** — ricerca, filtro di stato, intervallo, ordinamento e paginazione
 * finiscono nella query string dell'API. Ordinare in pagina 3 di 29 le 20 righe che si hanno
 * in mano darebbe un ordinamento falso.
 *
 * Il periodo arriva dalla testata dell'area, ma qui si può togliere: chi cerca un numero
 * d'ordine lo cerca in tutta la storia del negozio, non negli ultimi trenta giorni. Il
 * filtro attivo è sempre visibile come chip, così nessun risultato mancante resta inspiegato.
 */
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { routeParam } from '../../../core/utils/route-input';

import { AdminApi } from '../../../core/api/admin.service';
import type {
  AdminOrderSort,
  AdminOrdersQuery,
  OrderStatus,
  Page,
  AdminOrderListItem,
} from '../../../core/api/models';
import { ToastStore } from '../../../core/state/toast.store';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_ORDER,
  debouncedSignal,
  formatDateTime,
  formatMoney,
  toApiError,
} from '../../../core/utils';
import {
  UiButton,
  UiInput,
  UiPagination,
  UiSelect,
  UiTable,
  type UiSelectOption,
  type UiTableColumn,
  type UiTableSort,
} from '../../../shared/ui';
import { AdminStore } from '../admin.store';
import { AdminPaymentBadge, AdminStatusBadge } from '../components/admin-status-badge';

const PAGE_SIZE = 20;

const COLUMNS: readonly UiTableColumn[] = [
  { key: 'number', label: 'Ordine' },
  { key: 'customer', label: 'Cliente', hideBelow: 'sm' },
  { key: 'placed_at', label: 'Data', sortable: true },
  { key: 'status', label: 'Stato' },
  { key: 'payment', label: 'Pagamento', hideBelow: 'lg' },
  { key: 'items', label: 'Art.', align: 'right', hideBelow: 'md' },
  { key: 'total_cents', label: 'Totale', sortable: true, align: 'right' },
];

const STATUS_OPTIONS: readonly UiSelectOption[] = ORDER_STATUS_ORDER.map((status) => ({
  value: status,
  label: ORDER_STATUS_LABELS[status],
}));

const EMPTY_PAGE: Page<AdminOrderListItem> = { items: [], page: 1, size: PAGE_SIZE, total: 0, pages: 0 };

@Component({
  selector: 'app-admin-orders',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    UiButton,
    UiInput,
    UiPagination,
    UiSelect,
    UiTable,
    AdminPaymentBadge,
    AdminStatusBadge,
  ],
  host: { class: 'block' },
  template: `
    <!-- Filtri: una riga sopra la tabella, mai dentro -->
    <div class="flex flex-wrap items-end gap-2">
      <ui-input
        class="min-w-56 flex-1"
        size="sm"
        label="Cerca"
        labelHidden
        placeholder="Numero ordine, email o nome"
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
        class="w-52"
        size="sm"
        label="Stato"
        labelHidden
        placeholder="Tutti gli stati"
        [options]="statusOptions"
        [(value)]="status"
      />

      <ui-button size="sm" variant="secondary" [loading]="exporting()" (click)="exportCsv()">
        <svg
          slot="start"
          class="size-4"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M8 2v8m0 0L5 7m3 3 3-3M3 13h10" />
        </svg>
        Esporta CSV
      </ui-button>
    </div>

    <!-- Filtri attivi e conteggio -->
    <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
      <span class="tabular"
        >{{ result().total }} {{ result().total === 1 ? 'ordine' : 'ordini' }}</span
      >

      @if (usePeriod()) {
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-full border border-subtle bg-surface-raised px-2 py-0.5 font-medium text-default transition-colors duration-150 hover:text-strong focus-ring motion-reduce:transition-none"
          (click)="usePeriod.set(false)"
        >
          Periodo: {{ store.rangeLabel() }}
          <svg
            class="size-3"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="m4 4 8 8M12 4l-8 8" />
          </svg>
          <span class="sr-only">Rimuovi il filtro di periodo</span>
        </button>
      } @else {
        <button
          type="button"
          class="rounded-full border border-dashed border-subtle px-2 py-0.5 font-medium text-default hover:text-strong focus-ring"
          (click)="usePeriod.set(true)"
        >
          Tutta la storia · applica il periodo
        </button>
      }

      @if (search()) {
        <span class="rounded-full bg-surface-raised px-2 py-0.5">«{{ search() }}»</span>
      }
    </div>

    <ui-table
      class="mt-3"
      density="compact"
      caption="Ordini con cliente, stato, pagamento e totale"
      [columns]="columns"
      [(sort)]="sort"
      [loading]="loading() && result().items.length === 0"
      [empty]="!loading() && result().items.length === 0"
      emptyTitle="Nessun ordine trovato"
      [emptyMessage]="emptyMessage()"
    >
      @for (order of result().items; track order.number) {
        <tr
          [class]="
            'cursor-pointer ' + (loading() ? 'opacity-60 transition-opacity duration-200' : '')
          "
          (click)="open(order.number)"
        >
          <td>
            <a
              [routerLink]="['/admin/ordini', order.number]"
              class="font-medium text-strong hover:text-brand focus-ring"
              >{{ order.number }}</a
            >
            <span class="block text-xs text-muted sm:hidden">{{ order.customer_name }}</span>
          </td>
          <td class="hidden sm:table-cell">
            <span class="block truncate text-strong">{{ order.customer_name }}</span>
            <span class="block truncate text-xs text-muted">{{ order.customer_email }}</span>
          </td>
          <td class="whitespace-nowrap text-muted">{{ when(order.placed_at) }}</td>
          <td><app-admin-status-badge [status]="order.status" /></td>
          <td class="hidden lg:table-cell">
            <app-admin-payment-badge [status]="order.payment_status" />
          </td>
          <td class="hidden text-right tabular md:table-cell">{{ order.item_count }}</td>
          <td class="text-right font-semibold text-strong tabular">
            {{ money(order.total_cents, order.currency) }}
          </td>
        </tr>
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
export class AdminOrdersPage {
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastStore);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly store = inject(AdminStore);
  protected readonly columns = COLUMNS;
  protected readonly statusOptions = STATUS_OPTIONS;

  /** Link profondi dalla dashboard: `/admin/ordini?status=paid&q=…`. */
  readonly qParam = input('', { alias: 'q', transform: routeParam });
  readonly statusParam = input('', { alias: 'status', transform: routeParam });

  protected readonly search = linkedSignal(() => this.qParam());
  protected readonly status = linkedSignal(() => this.statusParam());
  protected readonly usePeriod = signal(true);
  protected readonly sort = signal<UiTableSort | null>({ key: 'placed_at', direction: 'desc' });
  protected readonly exporting = signal(false);

  /** Una richiesta per pausa di digitazione, non una per tasto. */
  private readonly debouncedSearch = debouncedSignal(this.search, 300);

  private readonly sortParam = computed<AdminOrderSort>(() => {
    const sort = this.sort();
    if (!sort) return 'newest';
    if (sort.key === 'total_cents') return sort.direction === 'asc' ? 'total_asc' : 'total_desc';
    return sort.direction === 'asc' ? 'oldest' : 'newest';
  });

  /**
   * Cambiare un filtro riporta a pagina 1: restare a pagina 7 di un elenco che ora ha due
   * pagine mostrerebbe una tabella vuota senza spiegazione.
   */
  protected readonly page = linkedSignal<string, number>({
    source: () =>
      [
        this.debouncedSearch(),
        this.status(),
        this.sortParam(),
        this.usePeriod() ? `${this.store.range().from}:${this.store.range().to}` : 'all',
      ].join('|'),
    computation: () => 1,
  });

  private readonly query = computed<AdminOrdersQuery>(() => {
    const range = this.usePeriod() ? this.store.range() : null;
    const term = this.debouncedSearch().trim();
    const status = this.status();
    return {
      page: this.page(),
      size: PAGE_SIZE,
      q: term || undefined,
      status: status ? (status as OrderStatus) : undefined,
      sort: this.sortParam(),
      from: range?.from,
      to: range?.to,
    };
  });

  private readonly ordersRes = rxResource({
    params: () => this.query(),
    stream: ({ params }) => this.api.listOrders(params),
    defaultValue: EMPTY_PAGE,
  });

  protected readonly result = computed(() => this.ordersRes.value());
  protected readonly loading = this.ordersRes.isLoading;

  protected readonly emptyMessage = computed(() => {
    const parts: string[] = [];
    if (this.search().trim()) parts.push('la ricerca');
    if (this.status()) parts.push('lo stato');
    if (this.usePeriod()) parts.push('il periodo');
    if (parts.length === 0) return 'Non c’è ancora nessun ordine.';
    return `Prova ad allargare ${parts.join(', ')}.`;
  });

  protected open(orderNumber: string): void {
    void this.router.navigate(['/admin/ordini', orderNumber]);
  }

  protected when(iso: string): string {
    return formatDateTime(iso);
  }

  protected money(cents: number, currency: string): string {
    return formatMoney(cents, currency);
  }

  /**
   * Export con **gli stessi filtri** della tabella, senza paginazione: si esporta ciò che si
   * sta guardando, non le venti righe della pagina corrente.
   */
  protected exportCsv(): void {
    if (!this.isBrowser || this.exporting()) return;
    const { page: _page, size: _size, ...filters } = this.query();
    this.exporting.set(true);

    this.api.exportOrdersCsv(filters).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        const url = URL.createObjectURL(blob);
        const link = this.document.createElement('a');
        link.href = url;
        link.download = this.fileName();
        link.rel = 'noopener';
        link.click();
        URL.revokeObjectURL(url);
        this.toasts.success('Export pronto', link.download);
      },
      error: (error: unknown) => {
        this.exporting.set(false);
        this.toasts.error('Export non riuscito', toApiError(error).message);
      },
    });
  }

  private fileName(): string {
    const range = this.usePeriod() ? this.store.range() : null;
    const suffix = range ? `${range.from}_${range.to}` : 'tutti';
    return `ordini-${suffix}.csv`;
  }
}
