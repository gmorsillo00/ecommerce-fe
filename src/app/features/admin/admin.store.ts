/**
 * Stato condiviso dell'area amministrativa.
 *
 * Due responsabilità, tenute separate:
 *
 * 1. **Il periodo di analisi**, che vive qui e non nelle pagine perché è uno solo per tutta
 *    l'area: la testata lo cambia, dashboard e liste si riallineano. Il contratto vuole
 *    `from` **incluso** e `to` **escluso** (`>= from AND < to`, fuso `Europe/Rome`): lo
 *    store espone il `to` esclusivo verso l'API e la data inclusiva verso l'interfaccia,
 *    così nessuna pagina deve ricordarsi di aggiungere un giorno.
 * 2. **I dati della dashboard**, caricati con `rxResource` (una risorsa per riquadro): un
 *    riquadro lento o in errore non blocca gli altri, e il cambio di periodo li ricarica
 *    tutti da sé perché `params` legge `range()`.
 *
 * Cosa **non** sta qui: lo stato delle tabelle (pagina, ricerca, ordinamento). È stato di
 * una schermata, non dell'area: vive nella pagina che lo mostra.
 *
 * Nota sui riquadri operativi ("Da spedire", "Scorte basse"): sono volutamente **fuori dal
 * periodo**. Un ordine pagato tre mesi fa e mai spedito è un problema di oggi; filtrarlo
 * via col selettore del periodo lo nasconderebbe proprio quando serve vederlo.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { combineLatest, map } from 'rxjs';

import { AdminApi } from '../../core/api/admin.service';
import type {
  AdminCustomersStats,
  AdminOrderListItem,
  AdminOverview,
  IsoDate,
  ItemsResponse,
  LowStockItem,
  OrderStatusBucket,
  RevenueSeriesResponse,
  TopProduct,
} from '../../core/api/models';
import { lastDaysRange, toIsoDate } from '../../core/utils';

// ─────────────────────────────────────────────────────────────────────────────
// Periodo
// ─────────────────────────────────────────────────────────────────────────────

export type AdminPeriodPreset = 'today' | 'last7' | 'last30' | 'year' | 'custom';

/** Intervallo come lo vuole l'API: `to` **escluso**. */
export interface AdminDateRange {
  from: IsoDate;
  to: IsoDate;
}

export interface AdminPeriodPresetOption {
  id: AdminPeriodPreset;
  label: string;
  /** Etichetta del confronto mostrata sotto ai KPI. */
  comparison: string;
}

export const ADMIN_PERIOD_PRESETS: readonly AdminPeriodPresetOption[] = [
  { id: 'today', label: 'Oggi', comparison: 'vs ieri' },
  { id: 'last7', label: '7 giorni', comparison: 'vs 7 giorni prima' },
  { id: 'last30', label: '30 giorni', comparison: 'vs 30 giorni prima' },
  { id: 'year', label: "Quest'anno", comparison: 'vs periodo precedente' },
  { id: 'custom', label: 'Personalizzato', comparison: 'vs periodo precedente' },
];

const MONTHS_SHORT = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
] as const;

/** `2026-07-25` + n giorni, senza passare da `Date` locale più di una volta. */
export function addIsoDays(date: IsoDate, days: number): IsoDate {
  const [year, month, day] = date.split('-').map(Number);
  return toIsoDate(new Date(year, month - 1, day + days));
}

/** Data ISO → `25 lug 2026`, senza `Date` e quindi senza sorprese di fuso. */
export function formatIsoDateShort(date: IsoDate, withYear = true): string {
  const [year, month, day] = date.split('-').map(Number);
  const label = `${day} ${MONTHS_SHORT[Math.min(11, Math.max(0, month - 1))]}`;
  return withYear ? `${label} ${year}` : label;
}

/** Intervallo di un preset, calcolato al momento della scelta (mai memorizzato "ieri"). */
export function rangeForPreset(preset: AdminPeriodPreset, now = new Date()): AdminDateRange {
  switch (preset) {
    case 'today':
      return lastDaysRange(1, now);
    case 'last7':
      return lastDaysRange(7, now);
    case 'year':
      return {
        from: toIsoDate(new Date(now.getFullYear(), 0, 1)),
        to: toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)),
      };
    case 'last30':
    case 'custom':
    default:
      return lastDaysRange(30, now);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Store
// ─────────────────────────────────────────────────────────────────────────────

/** Lista di lavoro "da spedire": ordini pagati o in preparazione, i più vecchi per primi. */
export interface AdminToShip {
  /** Quanti ne esistono in totale, non quanti ne sono in lista. */
  total: number;
  items: AdminOrderListItem[];
}

const EMPTY_SERIES: RevenueSeriesResponse = { granularity: 'day', points: [] };
const EMPTY_ITEMS = { items: [] };

@Injectable({ providedIn: 'root' })
export class AdminStore {
  private readonly api = inject(AdminApi);

  private readonly _preset = signal<AdminPeriodPreset>('last30');
  private readonly _range = signal<AdminDateRange>(rangeForPreset('last30'));

  readonly preset = this._preset.asReadonly();
  /** Intervallo da passare all'API: `to` escluso. */
  readonly range = this._range.asReadonly();

  /** Estremo destro **inclusivo**, quello che l'utente vede e sceglie. */
  readonly displayTo = computed(() => addIsoDays(this._range().to, -1));

  readonly rangeLabel = computed(() => {
    const from = this._range().from;
    const to = this.displayTo();
    if (from === to) return formatIsoDateShort(from);
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    return `${formatIsoDateShort(from, !sameYear)} – ${formatIsoDateShort(to)}`;
  });

  /** Testo del confronto mostrato accanto alla variazione percentuale. */
  readonly comparisonLabel = computed(
    () =>
      ADMIN_PERIOD_PRESETS.find((option) => option.id === this._preset())?.comparison ??
      'vs periodo precedente',
  );

  // ── Comandi sul periodo ──────────────────────────────────────────────────

  setPreset(preset: AdminPeriodPreset): void {
    if (preset === 'custom') {
      // Il personalizzato parte dall'intervallo corrente: l'utente aggiusta, non ricomincia.
      this._preset.set('custom');
      return;
    }
    this._preset.set(preset);
    this._range.set(rangeForPreset(preset));
  }

  /** `from` e `to` **inclusivi**, come li digita l'utente. Ordine invertito? Si scambia. */
  setCustomRange(fromInclusive: IsoDate, toInclusive: IsoDate): void {
    if (!fromInclusive || !toInclusive) return;
    const [from, to] =
      fromInclusive <= toInclusive ? [fromInclusive, toInclusive] : [toInclusive, fromInclusive];
    this._preset.set('custom');
    this._range.set({ from, to: addIsoDays(to, 1) });
  }

  // ── Dati della dashboard ─────────────────────────────────────────────────

  private readonly overviewRes = rxResource({
    params: () => this.range(),
    stream: ({ params }) => this.api.statsOverview(params),
  });

  private readonly seriesRes = rxResource({
    params: () => this.range(),
    stream: ({ params }) => this.api.statsRevenueSeries(params),
    defaultValue: EMPTY_SERIES,
  });

  private readonly topProductsRes = rxResource({
    params: () => this.range(),
    stream: ({ params }) => this.api.statsTopProducts({ ...params, limit: 10, by: 'revenue' }),
    defaultValue: EMPTY_ITEMS as ItemsResponse<TopProduct>,
  });

  private readonly statusRes = rxResource({
    params: () => this.range(),
    stream: ({ params }) => this.api.statsOrderStatus(params),
    defaultValue: EMPTY_ITEMS as ItemsResponse<OrderStatusBucket>,
  });

  private readonly customersRes = rxResource({
    params: () => this.range(),
    stream: ({ params }) => this.api.statsCustomers(params),
  });

  /** Fuori dal periodo: è una lista di lavoro, non una statistica. */
  private readonly lowStockRes = rxResource({
    stream: () => this.api.lowStock(),
    defaultValue: EMPTY_ITEMS as ItemsResponse<LowStockItem>,
  });

  /**
   * "Da spedire" = pagati + in preparazione. Sono due stati, e il filtro dell'API ne accetta
   * uno solo: due richieste unite qui, i più vecchi in testa (chi aspetta da più tempo).
   */
  private readonly toShipRes = rxResource<AdminToShip, undefined>({
    stream: () =>
      combineLatest([
        this.api.listOrders({ status: 'paid', sort: 'oldest', size: 5 }),
        this.api.listOrders({ status: 'processing', sort: 'oldest', size: 5 }),
      ]).pipe(
        map(([paid, processing]) => ({
          total: paid.total + processing.total,
          items: [...paid.items, ...processing.items]
            .sort((a, b) => a.placed_at.localeCompare(b.placed_at))
            .slice(0, 6),
        })),
      ),
    defaultValue: { total: 0, items: [] } satisfies AdminToShip,
  });

  // ── Lettura ──────────────────────────────────────────────────────────────
  // `hasValue()` invece di `value()`: in stato di errore `value()` solleva.

  readonly overview = computed<AdminOverview | null>(() =>
    this.overviewRes.hasValue() ? this.overviewRes.value() : null,
  );
  readonly overviewLoading = this.overviewRes.isLoading;
  readonly overviewFailed = computed(() => this.overviewRes.error() !== undefined);

  readonly series = computed(() => this.seriesRes.value());
  readonly seriesLoading = this.seriesRes.isLoading;
  readonly seriesFailed = computed(() => this.seriesRes.error() !== undefined);

  readonly topProducts = computed(() => this.topProductsRes.value().items);
  readonly topProductsLoading = this.topProductsRes.isLoading;

  readonly orderStatuses = computed(() => this.statusRes.value().items);
  readonly orderStatusesLoading = this.statusRes.isLoading;

  readonly customersStats = computed<AdminCustomersStats | null>(() =>
    this.customersRes.hasValue() ? this.customersRes.value() : null,
  );
  readonly customersStatsLoading = this.customersRes.isLoading;

  readonly lowStock = computed(() => this.lowStockRes.value().items);
  readonly lowStockLoading = this.lowStockRes.isLoading;

  readonly toShip = computed(() => this.toShipRes.value());
  readonly toShipLoading = this.toShipRes.isLoading;

  /** Serie per le sparkline dei KPI: servono almeno due punti perché abbiano senso. */
  readonly revenueSpark = computed(() => {
    const points = this.series().points;
    return points.length > 1 ? points.map((point) => point.revenue_cents) : null;
  });

  readonly ordersSpark = computed(() => {
    const points = this.series().points;
    return points.length > 1 ? points.map((point) => point.orders_count) : null;
  });

  /** Somma della serie: deve coincidere con l'incasso lordo dell'overview (verifica viva). */
  readonly seriesTotalCents = computed(() =>
    this.series().points.reduce((total, point) => total + point.revenue_cents, 0),
  );

  // ── Comandi ──────────────────────────────────────────────────────────────

  /** Ricarica tutto ciò che dipende dal periodo. */
  reloadStats(): void {
    this.overviewRes.reload();
    this.seriesRes.reload();
    this.topProductsRes.reload();
    this.statusRes.reload();
    this.customersRes.reload();
  }

  /** Ricarica i riquadri operativi: da chiamare dopo un'azione su un ordine o sullo stock. */
  reloadOperations(): void {
    this.toShipRes.reload();
    this.lowStockRes.reload();
    this.overviewRes.reload();
  }
}
