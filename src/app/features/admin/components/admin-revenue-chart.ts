/**
 * Grafico degli incassi nel tempo: area + linea, **SVG scritto a mano**.
 *
 * Perché senza libreria: qui serve una curva, cinque linee di griglia e un tooltip. Una
 * libreria di grafici costa centinaia di kilobyte compressi e porta il proprio sistema di
 * colori, che poi va combattuto per farlo tornare ai token del tema.
 *
 * Come è costruito
 * ----------------
 * - Il tracciato vive in un `viewBox="0 0 100 100"` con `preserveAspectRatio="none"`: le
 *   coordinate sono percentuali, quindi il grafico è responsive senza misurare il DOM (e
 *   senza `ResizeObserver`, che sul server non esiste). Gli spessori restano di 1-2px reali
 *   grazie a `vector-effect="non-scaling-stroke"`.
 * - Punti, etichette, mirino e tooltip sono **HTML posizionato in percentuale** sopra l'SVG:
 *   un cerchio HTML resta rotondo anche con l'aspect ratio deformato, e un `<button>` vero
 *   dà focus da tastiera e area di tocco larga senza reinventare l'accessibilità.
 * - Ogni punto ha una banda a tutta altezza come area sensibile: si mira a un giorno, non a
 *   un cerchio da 8px. È il comportamento di un mirino, ottenuto senza calcoli di puntatore.
 * - Tastiera: un solo punto è tabulabile (roving tabindex), le frecce scorrono la serie.
 *
 * Casi limite gestiti: nessun punto, **tutti a zero** (la curva resta sulla base e il
 * riquadro lo dice), un solo punto (linea piatta e punto al centro).
 */
import { ChangeDetectionStrategy, Component, ElementRef, computed, input, signal, viewChildren } from '@angular/core';

import type { Granularity, RevenuePoint } from '../../../core/api/models';
import { formatMoney } from '../../../core/utils';
import { UiEmptyState, UiSkeleton, uiId } from '../../../shared/ui';

interface ChartPoint {
  bucket: string;
  /** Etichetta breve per l'asse. */
  short: string;
  /** Etichetta lunga per tooltip e screen reader. */
  long: string;
  revenueCents: number;
  ordersCount: number;
  /** Posizione orizzontale in percentuale. */
  x: number;
  /** Altezza in percentuale, misurata dalla base. */
  yPct: number;
  /** Ordinata nel sistema dell'SVG (0 in alto). */
  svgY: number;
  /** Punto troppo in alto: il tooltip va messo sotto, non sopra. */
  flip: boolean;
}

const MONTHS_SHORT = [
  'gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic',
] as const;

const MONTHS_LONG = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre',
] as const;

/** Massimo "tondo" per l'asse: 1, 2, 2.5 o 5 per la potenza di dieci più vicina. */
function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const normalized = value / base;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return step * base;
}

/** Asse: euro interi con separatore di migliaia, decimali solo se servono davvero. */
const axisFormatter = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });

function formatAxisCents(cents: number): string {
  return `${axisFormatter.format(cents / 100)} €`;
}

@Component({
  selector: 'app-admin-revenue-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiEmptyState, UiSkeleton],
  host: { class: 'block' },
  template: `
    @if (loading() && points().length === 0) {
      <ui-skeleton variant="rect" height="16rem" />
    } @else if (points().length === 0) {
      <ui-empty-state
        compact
        title="Nessun dato nel periodo"
        description="Cambia l'intervallo dalla testata per vedere una curva."
      />
    } @else {
      <figure
        [class]="
          'block transition-opacity duration-200 motion-reduce:transition-none ' +
          (loading() ? 'opacity-60' : '')
        "
      >
        <figcaption class="sr-only">{{ summary() }}</figcaption>

        <!-- Corpo: colonna delle etichette + area del tracciato -->
        <div class="flex items-stretch gap-2">
          <div class="relative w-16 shrink-0" aria-hidden="true">
            @for (tick of yTicks(); track tick.pct) {
              <span
                class="absolute right-0 translate-y-1/2 text-[10px] leading-none text-muted tabular"
                [style.bottom.%]="tick.pct"
                >{{ tick.label }}</span
              >
            }
          </div>

          <div class="relative h-56 min-w-0 flex-1 sm:h-64">
            <svg
              class="absolute inset-0 size-full overflow-visible text-brand"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                <linearGradient [attr.id]="gradientId" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="currentColor" stop-opacity="0.28" />
                  <stop offset="100%" stop-color="currentColor" stop-opacity="0.02" />
                </linearGradient>
              </defs>

              @for (tick of yTicks(); track tick.pct) {
                <line
                  x1="0"
                  x2="100"
                  [attr.y1]="100 - tick.pct"
                  [attr.y2]="100 - tick.pct"
                  class="text-subtle"
                  stroke="currentColor"
                  stroke-width="1"
                  vector-effect="non-scaling-stroke"
                />
              }

              <path [attr.d]="areaPath()" [attr.fill]="areaFill()" />
              <path
                [attr.d]="linePath()"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linejoin="round"
                stroke-linecap="round"
                vector-effect="non-scaling-stroke"
              />
            </svg>

            <!-- Tutto a zero: lo si dice, non si lascia indovinare una linea appoggiata alla base -->
            @if (allZero()) {
              <p
                class="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-muted"
              >
                Nessun incasso nel periodo selezionato
              </p>
            }

            <!-- Mirino sulla colonna attiva -->
            @if (active(); as point) {
              <span
                class="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-brand/40"
                [style.left.%]="point.x"
              ></span>
            }

            <!-- Punti: tutti quando la serie è corta, altrimenti solo estremo, picco e attivo -->
            @for (point of points(); track point.bucket; let i = $index) {
              @if (showDot(i)) {
                <span
                  [class]="dotClasses(i)"
                  [style.left.%]="point.x"
                  [style.bottom.%]="point.yPct"
                ></span>
              }
            }

            <!-- Etichetta diretta sul picco: un solo numero sul grafico, non trenta -->
            @if (peak(); as point) {
              @if (activeIndex() === null) {
                <span
                  class="pointer-events-none absolute -translate-x-1/2 -translate-y-2 rounded-md bg-surface-raised/90 px-1 text-[10px] font-semibold text-strong tabular"
                  [style.left.%]="point.x"
                  [style.bottom.%]="point.yPct"
                  >{{ money(point.revenueCents) }}</span
                >
              }
            }

            <!-- Tooltip: i valori sono anche nell'etichetta accessibile della banda -->
            @if (active(); as point) {
              <div
                class="pointer-events-none absolute z-20 rounded-lg border border-subtle bg-surface-raised px-2.5 py-1.5 shadow-md"
                [style.left.%]="point.x"
                [style.bottom.%]="point.flip ? null : point.yPct"
                [style.top.%]="point.flip ? 100 - point.yPct : null"
                [style.transform]="tooltipTransform(point)"
                aria-hidden="true"
              >
                <p class="flex items-center gap-1.5 text-sm leading-tight font-semibold text-strong tabular">
                  <span class="inline-block h-0.5 w-3 shrink-0 rounded-full bg-brand"></span>
                  {{ money(point.revenueCents) }}
                </p>
                <p class="mt-0.5 text-xs whitespace-nowrap text-muted">{{ point.long }}</p>
                <p class="text-xs text-muted tabular">
                  {{ point.ordersCount }} {{ point.ordersCount === 1 ? 'ordine' : 'ordini' }}
                </p>
              </div>
            }

            <!-- Aree sensibili: una banda per punto, larga come il passo dell'asse -->
            @for (point of points(); track point.bucket; let i = $index) {
              <button
                #band
                type="button"
                class="absolute inset-y-0 -translate-x-1/2 cursor-default rounded-sm focus-ring focus-visible:bg-brand/10"
                [style.left.%]="point.x"
                [style.width.%]="bandWidth()"
                [attr.tabindex]="i === focusIndex() ? 0 : -1"
                [attr.aria-label]="point.long + ': ' + money(point.revenueCents) + ', ' + point.ordersCount + (point.ordersCount === 1 ? ' ordine' : ' ordini')"
                (pointerenter)="activeIndex.set(i)"
                (pointerleave)="clearActive(i)"
                (focus)="activeIndex.set(i)"
                (blur)="clearActive(i)"
                (keydown)="onKeydown($event, i)"
              ></button>
            }
          </div>
        </div>

        <!-- Asse temporale -->
        <div class="mt-2 flex gap-2">
          <div class="w-16 shrink-0"></div>
          <div class="relative h-4 min-w-0 flex-1" aria-hidden="true">
            @for (tick of xTicks(); track tick.x) {
              <span [class]="xTickClasses(tick)" [style.left.%]="tick.x">{{ tick.label }}</span>
            }
          </div>
        </div>

        <p class="mt-2 text-xs text-muted">
          Passa sopra la curva o usa le frecce da tastiera per leggere i valori giorno per
          giorno.
        </p>
      </figure>
    }
  `,
})
export class AdminRevenueChart {
  readonly series = input<readonly RevenuePoint[]>([]);
  readonly granularity = input<Granularity>('day');
  readonly currency = input('EUR');
  readonly loading = input(false);

  protected readonly gradientId = uiId('admin-revenue-gradient');

  protected readonly activeIndex = signal<number | null>(null);
  protected readonly focusIndex = signal(0);

  private readonly bands = viewChildren<ElementRef<HTMLElement>>('band');

  protected readonly maxCents = computed(() =>
    this.series().reduce((max, point) => Math.max(max, point.revenue_cents), 0),
  );

  protected readonly allZero = computed(() => this.series().length > 0 && this.maxCents() === 0);

  /** Scala verticale: massimo arrotondato per eccesso, mai zero (divisione protetta). */
  private readonly scaleMax = computed(() => niceCeil(this.maxCents()));

  protected readonly points = computed<ChartPoint[]>(() => {
    const series = this.series();
    const count = series.length;
    if (count === 0) return [];
    const scale = this.scaleMax();
    const granularity = this.granularity();

    return series.map((point, index) => {
      const x = count === 1 ? 50 : (index / (count - 1)) * 100;
      const yPct = Math.min(100, (point.revenue_cents / scale) * 100);
      return {
        bucket: point.bucket,
        short: shortLabel(point.bucket, granularity),
        long: longLabel(point.bucket, granularity),
        revenueCents: point.revenue_cents,
        ordersCount: point.orders_count,
        x: round2(x),
        yPct: round2(yPct),
        svgY: round2(100 - yPct),
        flip: yPct > 68,
      };
    });
  });

  protected readonly active = computed(() => {
    const index = this.activeIndex();
    return index === null ? null : (this.points()[index] ?? null);
  });

  /** Indice del punto più alto: riceve l'unica etichetta diretta del grafico. */
  private readonly peakIndex = computed(() => {
    const points = this.points();
    if (points.length < 2 || this.maxCents() === 0) return null;
    let best = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i].revenueCents > points[best].revenueCents) best = i;
    }
    return best;
  });

  protected readonly peak = computed(() => {
    const index = this.peakIndex();
    return index === null ? null : this.points()[index];
  });

  protected readonly lastIndex = computed(() => this.points().length - 1);

  protected readonly bandWidth = computed(() => {
    const count = this.points().length;
    return count <= 1 ? 100 : round2(100 / (count - 1));
  });

  /** Cinque linee: base, tre intermedie, massimo. */
  protected readonly yTicks = computed(() => {
    const scale = this.scaleMax();
    return [0, 25, 50, 75, 100].map((pct) => ({
      pct,
      label: formatAxisCents((scale * pct) / 100),
    }));
  });

  /**
   * Fino a cinque etichette temporali, primo e ultimo sempre inclusi. Su schermo piccolo
   * ne restano tre (le posizioni pari), che con cinque tacche comprendono ancora gli estremi.
   */
  protected readonly xTicks = computed(() => {
    const points = this.points();
    const count = points.length;
    if (count === 0) return [];
    if (count === 1) return [{ x: points[0].x, label: points[0].short, position: 0, last: true }];

    const wanted = Math.min(count, 5);
    const seen = new Set<number>();
    const ticks: Array<{ x: number; label: string; position: number; last: boolean }> = [];
    for (let k = 0; k < wanted; k++) {
      const index = Math.round((k * (count - 1)) / (wanted - 1));
      if (seen.has(index)) continue;
      seen.add(index);
      ticks.push({
        x: points[index].x,
        label: points[index].short,
        position: k,
        last: index === count - 1,
      });
    }
    return ticks;
  });

  protected readonly summary = computed(() => {
    const points = this.points();
    if (points.length === 0) return 'Nessun dato disponibile.';
    const total = points.reduce((sum, point) => sum + point.revenueCents, 0);
    const unit =
      this.granularity() === 'hour' ? 'ora' : this.granularity() === 'month' ? 'mese' : 'giorno';
    const peak = this.peak();
    const peakPart = peak
      ? ` Punta di ${this.money(peak.revenueCents)} il ${peak.long}.`
      : '';
    return `Incasso per ${unit} da ${points[0].long} a ${points[points.length - 1].long}: totale ${this.money(total)}.${peakPart}`;
  });

  protected money(cents: number): string {
    return formatMoney(cents, this.currency());
  }

  protected areaFill(): string {
    return `url(#${this.gradientId})`;
  }

  protected readonly linePath = computed(() => {
    const points = this.points();
    if (points.length === 0) return '';
    if (points.length === 1) return `M0,${points[0].svgY} L100,${points[0].svgY}`;
    return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.svgY}`).join(' ');
  });

  protected readonly areaPath = computed(() => {
    const points = this.points();
    if (points.length === 0) return '';
    if (points.length === 1) {
      const y = points[0].svgY;
      return `M0,100 L0,${y} L100,${y} L100,100 Z`;
    }
    const line = points.map((point) => `L${point.x},${point.svgY}`).join(' ');
    return `M${points[0].x},100 ${line} L${points[points.length - 1].x},100 Z`;
  });

  /** Con serie corte i punti si vedono tutti; con trenta giorni resterebbe una collana. */
  protected showDot(index: number): boolean {
    if (this.points().length <= 14) return true;
    return index === this.activeIndex() || index === this.lastIndex() || index === this.peakIndex();
  }

  protected dotClasses(index: number): string {
    const activeDot = index === this.activeIndex();
    return [
      'pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full bg-brand ring-2 ring-surface-raised',
      activeDot ? 'size-3' : 'size-2.5',
    ].join(' ');
  }

  /** Tooltip agganciato al punto, ribaltato agli estremi per non uscire dal riquadro. */
  protected tooltipTransform(point: ChartPoint): string {
    const horizontal = point.x < 14 ? 'translateX(0)' : point.x > 86 ? 'translateX(-100%)' : 'translateX(-50%)';
    const vertical = point.flip ? 'translateY(0.75rem)' : 'translateY(-0.75rem)';
    return `${horizontal} ${vertical}`;
  }

  protected xTickClasses(tick: { position: number; last: boolean }): string {
    const alignment = tick.position === 0 ? 'translate-x-0' : tick.last ? '-translate-x-full' : '-translate-x-1/2';
    // Su schermo stretto restano le tacche pari: con cinque etichette sono prima, terza, ultima.
    const responsive = tick.position % 2 === 1 ? 'hidden sm:block' : '';
    return `absolute text-[10px] leading-none whitespace-nowrap text-muted tabular ${alignment} ${responsive}`;
  }

  protected clearActive(index: number): void {
    if (this.activeIndex() === index) this.activeIndex.set(null);
  }

  protected onKeydown(event: KeyboardEvent, index: number): void {
    const count = this.points().length;
    let next = index;
    switch (event.key) {
      case 'ArrowRight':
        next = Math.min(count - 1, index + 1);
        break;
      case 'ArrowLeft':
        next = Math.max(0, index - 1);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.focusIndex.set(next);
    this.activeIndex.set(next);
    this.bands()[next]?.nativeElement.focus();
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Le etichette si compongono dalle **parti della stringa**, non da un `Date`: il bucket è
 * già nel fuso del negozio (`Europe/Rome`) e ricostruirlo come data locale lo sposterebbe
 * di un'ora o di un giorno sui client con un altro fuso.
 */
function shortLabel(bucket: string, granularity: Granularity): string {
  if (granularity === 'hour') return bucket.slice(11, 16) || bucket;
  const [year, month, day] = bucket.split(/[-T]/);
  const monthLabel = MONTHS_SHORT[monthIndex(month)];
  if (granularity === 'month') return `${monthLabel} ${year.slice(2)}`;
  return `${Number(day)} ${monthLabel}`;
}

function longLabel(bucket: string, granularity: Granularity): string {
  const [year, month, day] = bucket.split(/[-T]/);
  const monthLabel = MONTHS_LONG[monthIndex(month)];
  if (granularity === 'hour') return `${Number(day)} ${monthLabel}, ore ${bucket.slice(11, 16)}`;
  if (granularity === 'month') return `${monthLabel} ${year}`;
  return `${Number(day)} ${monthLabel} ${year}`;
}

function monthIndex(month: string | undefined): number {
  const value = Number(month ?? 1) - 1;
  return Math.min(11, Math.max(0, Number.isNaN(value) ? 0 : value));
}
