/**
 * Clienti: chi compra, quanto, quando ha comprato l'ultima volta.
 *
 * L'ultima colonna è quella che conta più di tutte: un cliente da otto ordini che non compra
 * da sei mesi è un problema, e un elenco ordinato solo per totale speso lo nasconde.
 *
 * Il dettaglio si apre in un dialogo invece di una rotta: qui si arriva per rispondere a una
 * domanda su un cliente mentre si sta guardando l'elenco, e perdere la posizione nell'elenco
 * per leggere due indirizzi è un cattivo affare. La lista degli ordini recenti porta al
 * dettaglio d'ordine, che invece è una rotta vera.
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

import { AdminApi } from '../../../core/api/admin.service';
import type { AdminCustomerListItem, Page, Uuid } from '../../../core/api/models';
import {
  debouncedSignal,
  formatDateHuman,
  formatDateShort,
  formatMoney,
  toApiError,
} from '../../../core/utils';
import {
  UiButton,
  UiDialog,
  UiInput,
  UiPagination,
  UiSkeleton,
  UiTable,
  type UiTableColumn,
} from '../../../shared/ui';
import { AdminStatusBadge } from '../components/admin-status-badge';

const PAGE_SIZE = 20;

const COLUMNS: readonly UiTableColumn[] = [
  { key: 'name', label: 'Cliente' },
  { key: 'orders', label: 'Ordini', align: 'right' },
  { key: 'spent', label: 'Totale speso', align: 'right' },
  { key: 'created', label: 'Registrato', hideBelow: 'md' },
  { key: 'last', label: 'Ultimo ordine' },
];

const EMPTY_PAGE: Page<AdminCustomerListItem> = {
  items: [],
  page: 1,
  size: PAGE_SIZE,
  total: 0,
  pages: 0,
};

@Component({
  selector: 'app-admin-customers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    UiButton,
    UiDialog,
    UiInput,
    UiPagination,
    UiSkeleton,
    UiTable,
    AdminStatusBadge,
  ],
  host: { class: 'block' },
  template: `
    <div class="flex flex-wrap items-end gap-2">
      <ui-input
        class="min-w-56 flex-1"
        size="sm"
        label="Cerca"
        labelHidden
        placeholder="Nome o email"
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
    </div>

    <p class="mt-2 text-xs text-muted tabular">
      {{ result().total }} {{ result().total === 1 ? 'cliente' : 'clienti' }} con un account
    </p>

    <ui-table
      class="mt-3"
      density="compact"
      caption="Clienti con numero di ordini, totale speso e data dell'ultimo ordine"
      [columns]="columns"
      [loading]="loading() && result().items.length === 0"
      [empty]="!loading() && result().items.length === 0"
      emptyTitle="Nessun cliente"
      emptyMessage="Nessun account corrisponde alla ricerca."
    >
      @for (customer of result().items; track customer.id) {
        <tr
          [class]="
            'cursor-pointer ' + (loading() ? 'opacity-60 transition-opacity duration-200' : '')
          "
          (click)="openDetail(customer.id)"
        >
          <td>
            <button
              type="button"
              class="block max-w-64 truncate text-left font-medium text-strong hover:text-brand focus-ring"
              (click)="openDetail(customer.id)"
            >
              {{ customer.full_name }}
            </button>
            <span class="block max-w-64 truncate text-xs text-muted">{{ customer.email }}</span>
          </td>
          <td class="text-right tabular">{{ customer.orders_count }}</td>
          <td class="text-right font-semibold text-strong tabular">
            {{ money(customer.total_spent_cents) }}
          </td>
          <td class="hidden whitespace-nowrap text-muted md:table-cell">
            {{ short(customer.created_at) }}
          </td>
          <td class="whitespace-nowrap text-muted">
            @if (customer.last_order_at) {
              {{ human(customer.last_order_at) }}
            } @else {
              <span class="text-muted">mai</span>
            }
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

    <!-- Dettaglio: indirizzi e ultimi ordini -->
    <ui-dialog
      [(open)]="detailOpen"
      size="xl"
      [title]="detailTitle()"
      [description]="detailSubtitle()"
      (closed)="selectedId.set(null)"
    >
      @if (detailLoading()) {
        <ui-skeleton [lines]="6" />
      } @else if (detailError(); as message) {
        <p class="text-sm text-danger" role="alert">{{ message }}</p>
      } @else if (detail(); as data) {
        <dl class="grid grid-cols-3 gap-2 rounded-lg bg-surface-sunken px-3 py-2 text-center">
          <div>
            <dt class="text-xs text-muted">Ordini</dt>
            <dd class="text-sm font-semibold text-strong tabular">{{ data.orders_count }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Totale speso</dt>
            <dd class="text-sm font-semibold text-strong tabular">
              {{ money(data.total_spent_cents) }}
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Cliente dal</dt>
            <dd class="text-sm font-semibold text-strong">{{ short(data.user.created_at) }}</dd>
          </div>
        </dl>

        <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p class="text-xs font-medium tracking-wide text-muted uppercase">Indirizzi</p>
            @if (data.addresses.length === 0) {
              <p class="mt-1 text-sm text-muted">Nessun indirizzo salvato.</p>
            } @else {
              <ul class="mt-1 space-y-2">
                @for (address of data.addresses; track address.id) {
                  <li class="rounded-lg border border-subtle px-3 py-2 text-sm">
                    <span class="block font-medium text-strong"
                      >{{ address.first_name }} {{ address.last_name }}</span
                    >
                    <span class="block">{{ address.line1 }}</span>
                    @if (address.line2) {
                      <span class="block">{{ address.line2 }}</span>
                    }
                    <span class="block text-muted"
                      >{{ address.postal_code }} {{ address.city }} ({{ address.province }})</span
                    >
                    @if (address.is_default_shipping || address.is_default_billing) {
                      <span class="mt-1 block text-xs text-brand">
                        @if (address.is_default_shipping) {
                          Spedizione predefinita
                        }
                        @if (address.is_default_shipping && address.is_default_billing) {
                          ·
                        }
                        @if (address.is_default_billing) {
                          Fatturazione predefinita
                        }
                      </span>
                    }
                  </li>
                }
              </ul>
            }
          </div>

          <div>
            <p class="text-xs font-medium tracking-wide text-muted uppercase">Ultimi ordini</p>
            @if (data.recent_orders.length === 0) {
              <p class="mt-1 text-sm text-muted">Nessun ordine.</p>
            } @else {
              <ul class="mt-1 divide-y divide-subtle">
                @for (order of data.recent_orders; track order.number) {
                  <li class="flex items-center justify-between gap-2 py-2 first:pt-0">
                    <span class="min-w-0">
                      <a
                        [routerLink]="['/admin/ordini', order.number]"
                        class="block truncate text-sm font-medium text-strong hover:text-brand focus-ring"
                        (click)="detailOpen.set(false)"
                        >{{ order.number }}</a
                      >
                      <span class="block text-xs text-muted">{{ human(order.placed_at) }}</span>
                    </span>
                    <span class="flex shrink-0 items-center gap-2">
                      <span class="text-sm font-semibold text-strong tabular">{{
                        money(order.total_cents, order.currency)
                      }}</span>
                      <app-admin-status-badge [status]="order.status" />
                    </span>
                  </li>
                }
              </ul>
            }
          </div>
        </div>
      }

      <div slot="footer" class="flex justify-end">
        <ui-button size="sm" variant="secondary" (click)="detailOpen.set(false)">Chiudi</ui-button>
      </div>
    </ui-dialog>
  `,
})
export class AdminCustomersPage {
  private readonly api = inject(AdminApi);
  protected readonly columns = COLUMNS;

  /** Link profondo dal dettaglio ordine: `/admin/clienti?q=email`. */
  readonly qParam = input('', { alias: 'q', transform: routeParam });

  protected readonly search = linkedSignal(() => this.qParam());
  protected readonly selectedId = signal<Uuid | null>(null);
  protected readonly detailOpen = signal(false);

  private readonly debouncedSearch = debouncedSignal(this.search, 300);

  protected readonly page = linkedSignal<string, number>({
    source: () => this.debouncedSearch(),
    computation: () => 1,
  });

  private readonly customersRes = rxResource({
    params: () => ({
      page: this.page(),
      size: PAGE_SIZE,
      q: this.debouncedSearch().trim() || undefined,
    }),
    stream: ({ params }) => this.api.listCustomers(params),
    defaultValue: EMPTY_PAGE,
  });

  protected readonly result = computed(() => this.customersRes.value());
  protected readonly loading = this.customersRes.isLoading;

  private readonly detailRes = rxResource({
    params: () => this.selectedId() ?? undefined,
    stream: ({ params }) => this.api.getCustomer(params),
  });

  protected readonly detail = computed(() =>
    this.detailRes.hasValue() ? this.detailRes.value() : null,
  );
  protected readonly detailLoading = this.detailRes.isLoading;

  protected readonly detailTitle = computed(() => this.detail()?.user.full_name ?? 'Scheda cliente');
  protected readonly detailSubtitle = computed(() => this.detail()?.user.email ?? null);

  protected readonly detailError = computed(() => {
    const error = this.detailRes.error();
    return error ? toApiError(error).message : null;
  });

  protected openDetail(id: Uuid): void {
    this.selectedId.set(id);
    this.detailOpen.set(true);
  }

  protected money(cents: number, currency = 'EUR'): string {
    return formatMoney(cents, currency);
  }

  protected short(iso: string): string {
    return formatDateShort(iso);
  }

  protected human(iso: string): string {
    return formatDateHuman(iso);
  }
}
