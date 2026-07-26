/**
 * Dashboard: i pochi numeri su cui si prendono decisioni, nell'ordine in cui si guardano.
 *
 * 1. Quattro KPI con la variazione sul periodo precedente (segno, colore, e trattino quando
 *    il confronto non esiste: il backend manda `null`, non "+∞%").
 * 2. La curva degli incassi, che è la domanda vera — non «quanto», ma «come sta andando».
 * 3. Distribuzione degli stati e top prodotti: dove sono gli ordini, cosa li ha generati.
 * 4. Due riquadri operativi (da spedire, scorte basse) con il link all'azione: una dashboard
 *    che dice «11 ordini da spedire» e non ti porta dagli ordini ti fa perdere tempo.
 * 5. Clienti nuovi contro ricorrenti, con le definizioni scritte accanto ai numeri.
 *
 * Definizioni che valgono per tutta la pagina (dal contratto):
 * - **incasso lordo**: somma dei totali degli ordini in `paid, processing, shipped,
 *   delivered`. Esclusi `pending_payment`, `cancelled`, `payment_failed`.
 * - **incasso netto**: lordo − rimborsi registrati nel periodo (può essere negativo se nel
 *   periodo si rimborsano ordini incassati prima: è corretto, non un bug).
 * - **AOV**: lordo / numero ordini, divisione protetta dallo zero.
 * - **tasso di conversione**: carrelli convertiti / carrelli creati nel periodo.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { formatDateHuman, formatInteger, formatMoney } from '../../../core/utils';
import { UiButton, UiCard, UiSkeleton } from '../../../shared/ui';
import { AdminStore } from '../admin.store';
import { AdminCustomersSplit } from '../components/admin-customers-split';
import { AdminKpiCard } from '../components/admin-kpi-card';
import { AdminRevenueChart } from '../components/admin-revenue-chart';
import { AdminStatusBadge } from '../components/admin-status-badge';
import { AdminStatusBars } from '../components/admin-status-bars';
import { AdminTopProducts } from '../components/admin-top-products';

@Component({
  selector: 'app-admin-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    UiButton,
    UiCard,
    UiSkeleton,
    AdminCustomersSplit,
    AdminKpiCard,
    AdminRevenueChart,
    AdminStatusBadge,
    AdminStatusBars,
    AdminTopProducts,
  ],
  host: { class: 'block' },
  template: `
    @if (store.overviewFailed()) {
      <div class="rounded-xl border border-subtle bg-surface-raised p-6 text-center">
        <p class="text-sm font-medium text-strong">Le statistiche non sono disponibili.</p>
        <p class="mt-1 text-sm text-muted">
          La richiesta al backend non è andata a buon fine. Riprova: se il problema resta,
          controlla i log dell'API.
        </p>
        <ui-button class="mt-4" size="sm" variant="secondary" (click)="store.reloadStats()">
          Riprova
        </ui-button>
      </div>
    }

    <!-- 1. KPI -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <app-admin-kpi-card
        label="Incasso lordo"
        [value]="moneyOr(overview()?.gross_revenue_cents)"
        [delta]="overview()?.gross_revenue_delta_pct ?? null"
        [comparison]="store.comparisonLabel()"
        [sparkline]="store.revenueSpark()"
        [loading]="store.overviewLoading()"
      />
      <app-admin-kpi-card
        label="Ordini"
        [value]="integerOr(overview()?.orders_count)"
        [delta]="overview()?.orders_count_delta_pct ?? null"
        [comparison]="store.comparisonLabel()"
        [sparkline]="store.ordersSpark()"
        [loading]="store.overviewLoading()"
      />
      <app-admin-kpi-card
        label="Valore medio ordine"
        [value]="moneyOr(overview()?.aov_cents)"
        [delta]="overview()?.aov_delta_pct ?? null"
        [comparison]="store.comparisonLabel()"
        [loading]="store.overviewLoading()"
      />
      <app-admin-kpi-card
        label="Articoli venduti"
        [value]="integerOr(overview()?.items_sold)"
        [delta]="overview()?.items_sold_delta_pct ?? null"
        [comparison]="store.comparisonLabel()"
        [loading]="store.overviewLoading()"
      />
    </div>

    <!-- 2. Curva degli incassi -->
    <div class="mt-3">
      <ui-card padding="md">
        <div class="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <h2 class="text-base font-semibold text-strong">Incassi nel tempo</h2>
            <p class="text-xs text-muted">
              {{ store.rangeLabel() }} · aggregato per {{ granularityLabel() }}
            </p>
          </div>
          <p class="text-right text-xs text-muted">
            Somma della serie
            <span class="ml-1 font-semibold text-strong tabular">{{
              money(store.seriesTotalCents())
            }}</span>
            @if (overview(); as data) {
              <span class="block">
                @if (store.seriesTotalCents() === data.gross_revenue_cents) {
                  coincide con l'incasso lordo
                } @else {
                  <span class="text-warning"
                    >diverge dall'incasso lordo ({{ money(data.gross_revenue_cents) }})</span
                  >
                }
              </span>
            }
          </p>
        </div>

        <app-admin-revenue-chart
          [series]="store.series().points"
          [granularity]="store.series().granularity"
          [currency]="currency()"
          [loading]="store.seriesLoading()"
        />
      </ui-card>
    </div>

    <!-- 3. Metriche di supporto -->
    <div class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="rounded-xl border border-subtle bg-surface-raised px-4 py-3">
        <p class="text-xs text-muted">Incasso netto</p>
        <p class="mt-0.5 text-lg font-semibold text-strong tabular">
          {{ money(overview()?.net_revenue_cents) }}
        </p>
        <p class="text-xs text-muted">lordo − rimborsi del periodo</p>
      </div>
      <div class="rounded-xl border border-subtle bg-surface-raised px-4 py-3">
        <p class="text-xs text-muted">Rimborsi</p>
        <p class="mt-0.5 text-lg font-semibold text-strong tabular">
          {{ money(overview()?.refunds_cents) }}
        </p>
        <p class="text-xs text-muted">registrati nel periodo</p>
      </div>
      <div class="rounded-xl border border-subtle bg-surface-raised px-4 py-3">
        <p class="text-xs text-muted">In attesa di pagamento</p>
        <p class="mt-0.5 text-lg font-semibold text-strong tabular">
          {{ integer(overview()?.pending_orders) }}
        </p>
        <a
          routerLink="/admin/ordini"
          [queryParams]="{ status: 'pending_payment' }"
          class="text-xs font-medium text-brand hover:underline focus-ring"
          >Vedi ordini</a
        >
      </div>
      <div class="rounded-xl border border-subtle bg-surface-raised px-4 py-3">
        <p class="text-xs text-muted">Conversione carrelli</p>
        <p class="mt-0.5 text-lg font-semibold text-strong tabular">{{ conversion() }}</p>
        <p class="text-xs text-muted">carrelli convertiti / carrelli creati</p>
      </div>
    </div>

    <!-- 4. Stati e prodotti -->
    <div class="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
      <ui-card
        title="Ordini per stato"
        subtitle="Conteggio e importo. Annullati, rimborsati e in attesa non entrano nell'incasso lordo."
      >
        <app-admin-status-bars
          [buckets]="store.orderStatuses()"
          [currency]="currency()"
          [loading]="store.orderStatusesLoading()"
        />
      </ui-card>

      <ui-card title="Top 10 prodotti" subtitle="Per ricavo nel periodo selezionato">
        <app-admin-top-products
          [products]="store.topProducts()"
          [currency]="currency()"
          [loading]="store.topProductsLoading()"
        />
      </ui-card>
    </div>

    <!-- 5. Riquadri operativi -->
    <div class="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
      <ui-card title="Da spedire" [subtitle]="toShipSubtitle()">
        <a
          slot="actions"
          routerLink="/admin/ordini"
          [queryParams]="{ status: 'paid' }"
          class="shrink-0 text-xs font-medium text-brand hover:underline focus-ring"
          >Tutti i pagati</a
        >

        @if (store.toShipLoading() && store.toShip().items.length === 0) {
          <ui-skeleton [lines]="4" />
        } @else if (store.toShip().items.length === 0) {
          <p class="py-6 text-center text-sm text-muted">
            Niente in coda: tutti gli ordini incassati sono già partiti.
          </p>
        } @else {
          <ul class="divide-y divide-subtle">
            @for (order of store.toShip().items; track order.number) {
              <li class="flex items-center justify-between gap-3 py-2 first:pt-0">
                <span class="min-w-0">
                  <a
                    [routerLink]="['/admin/ordini', order.number]"
                    class="block truncate text-sm font-medium text-strong hover:text-brand focus-ring"
                    >{{ order.number }}</a
                  >
                  <span class="block truncate text-xs text-muted"
                    >{{ order.customer_name }} · {{ placed(order.placed_at) }}</span
                  >
                </span>
                <span class="flex shrink-0 items-center gap-2">
                  <span class="text-sm font-semibold text-strong tabular">{{
                    money(order.total_cents)
                  }}</span>
                  <app-admin-status-badge [status]="order.status" />
                </span>
              </li>
            }
          </ul>
        }
      </ui-card>

      <ui-card
        title="Scorte basse"
        [subtitle]="lowStockSubtitle()"
      >
        <a
          slot="actions"
          routerLink="/admin/prodotti"
          class="shrink-0 text-xs font-medium text-brand hover:underline focus-ring"
          >Gestisci prodotti</a
        >

        @if (store.lowStockLoading() && store.lowStock().length === 0) {
          <ui-skeleton [lines]="4" />
        } @else if (store.lowStock().length === 0) {
          <p class="py-6 text-center text-sm text-muted">Nessuna variante sotto la soglia.</p>
        } @else {
          <ul class="divide-y divide-subtle">
            @for (item of store.lowStock().slice(0, 6); track item.variant_id) {
              <li class="flex items-center justify-between gap-3 py-2 first:pt-0">
                <span class="min-w-0">
                  <span class="block truncate text-sm font-medium text-strong">{{
                    item.product_name
                  }}</span>
                  <span class="block truncate text-xs text-muted"
                    >{{ item.variant_name }} · {{ item.sku }}</span
                  >
                </span>
                <span class="flex shrink-0 items-center gap-3">
                  <span
                    [class]="
                      item.available_qty === 0
                        ? 'text-sm font-semibold text-danger tabular'
                        : 'text-sm font-semibold text-warning tabular'
                    "
                    >{{ item.available_qty }}<span class="text-muted">/{{ item.low_stock_threshold }}</span></span
                  >
                  <a
                    routerLink="/admin/prodotti"
                    [queryParams]="{ q: item.product_name }"
                    class="text-xs font-medium text-brand hover:underline focus-ring"
                    >Rifornisci</a
                  >
                </span>
              </li>
            }
          </ul>
        }
      </ui-card>
    </div>

    <!-- 6. Clienti -->
    <div class="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
      <ui-card title="Clienti" subtitle="Nuovi = primo ordine nel periodo; ricorrenti = avevano già ordinato">
        <app-admin-customers-split
          [stats]="store.customersStats()"
          [currency]="currency()"
          [loading]="store.customersStatsLoading()"
        />
      </ui-card>

      <ui-card title="Come leggere questi numeri" subtitle="Definizioni in vigore, per non discutere sui totali">
        <dl class="space-y-2 text-sm">
          <div>
            <dt class="font-medium text-strong">Incasso lordo</dt>
            <dd class="text-muted">
              Somma dei totali degli ordini in stato pagato, in preparazione, spedito e
              consegnato. Restano fuori gli ordini in attesa di pagamento, annullati e
              rifiutati.
            </dd>
          </div>
          <div>
            <dt class="font-medium text-strong">Valore medio ordine</dt>
            <dd class="text-muted">Incasso lordo diviso il numero di ordini validi.</dd>
          </div>
          <div>
            <dt class="font-medium text-strong">Variazioni percentuali</dt>
            <dd class="text-muted">
              Confronto con il periodo precedente di pari durata. Se il periodo precedente è a
              zero il confronto non esiste e compare un trattino.
            </dd>
          </div>
          <div>
            <dt class="font-medium text-strong">Riquadri operativi</dt>
            <dd class="text-muted">
              «Da spedire» e «Scorte basse» ignorano il periodo: sono liste di lavoro di oggi,
              non statistiche.
            </dd>
          </div>
        </dl>
      </ui-card>
    </div>
  `,
})
export class DashboardPage {
  protected readonly store = inject(AdminStore);

  protected readonly overview = this.store.overview;

  protected readonly currency = computed(() => this.overview()?.currency ?? 'EUR');

  protected readonly granularityLabel = computed(() => {
    switch (this.store.series().granularity) {
      case 'hour':
        return 'ora';
      case 'month':
        return 'mese';
      default:
        return 'giorno';
    }
  });

  protected readonly conversion = computed(() => {
    const rate = this.overview()?.conversion_rate_pct;
    if (rate === null || rate === undefined) return '—';
    return `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(rate)}%`;
  });

  protected readonly toShipSubtitle = computed(() => {
    const total = this.store.toShip().total;
    if (total === 0) return 'Pagati e in preparazione, i più vecchi per primi';
    return `${total} ${total === 1 ? 'ordine' : 'ordini'} pagati o in preparazione · i più vecchi per primi`;
  });

  protected readonly lowStockSubtitle = computed(() => {
    const count = this.store.lowStock().length;
    if (count === 0) return 'Varianti sotto la soglia di riordino';
    return `${count} ${count === 1 ? 'variante' : 'varianti'} sotto la soglia di riordino`;
  });

  protected money(cents: number | null | undefined): string {
    return formatMoney(cents, this.currency());
  }

  protected integer(value: number | null | undefined): string {
    return formatInteger(value);
  }

  /**
   * `null` invece del trattino quando il dato non è ancora arrivato: il riquadro KPI
   * distingue «sto caricando» (scheletro) da «non c'è nulla da mostrare» (trattino).
   */
  protected moneyOr(cents: number | null | undefined): string | null {
    return cents === null || cents === undefined ? null : formatMoney(cents, this.currency());
  }

  protected integerOr(value: number | null | undefined): string | null {
    return value === null || value === undefined ? null : formatInteger(value);
  }

  protected placed(iso: string): string {
    return formatDateHuman(iso);
  }
}
