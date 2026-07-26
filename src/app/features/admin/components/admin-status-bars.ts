/**
 * Distribuzione degli ordini per stato: barre orizzontali con conteggio e importo.
 *
 * Il colore delle barre viene dai toni di stato del tema (gli stessi dei badge), non da una
 * palette categoriale: qui la categoria **è** lo stato, quindi "pagato" verde e "rifiutato"
 * rosso sono informazione, non decorazione. La lunghezza codifica il conteggio; l'importo è
 * scritto, perché due stati con lo stesso numero di ordini possono valere cifre diverse.
 *
 * Gli stati a zero restano in elenco: sapere che nessun pagamento è stato rifiutato è
 * un'informazione, e una riga che appare e sparisce fa perdere il confronto fra periodi.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { OrderStatus, OrderStatusBucket } from '../../../core/api/models';
import { ORDER_STATUS_ORDER, formatMoney, orderStatusTone } from '../../../core/utils';
import { UiSkeleton } from '../../../shared/ui';
import { AdminStatusBadge } from './admin-status-badge';

const BAR: Record<string, string> = {
  neutral: 'bg-muted',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

interface StatusRow extends OrderStatusBucket {
  width: number;
}

@Component({
  selector: 'app-admin-status-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AdminStatusBadge, UiSkeleton],
  host: { class: 'block' },
  template: `
    @if (loading() && rows().length === 0) {
      <ui-skeleton [lines]="6" />
    } @else if (rows().length === 0) {
      <p class="py-6 text-center text-sm text-muted">Nessun ordine nel periodo.</p>
    } @else {
      <ul
        [class]="
          'divide-y divide-subtle transition-opacity duration-200 motion-reduce:transition-none ' +
          (loading() ? 'opacity-60' : '')
        "
      >
        @for (row of rows(); track row.status) {
          <li class="py-2 first:pt-0 last:pb-0">
            <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <app-admin-status-badge [status]="row.status" />
              <p class="text-xs text-muted tabular">
                <span class="font-semibold text-strong">{{ row.count }}</span>
                {{ row.count === 1 ? 'ordine' : 'ordini' }}
                <span aria-hidden="true">·</span>
                {{ money(row.total_cents) }}
              </p>
            </div>
            <div class="mt-1.5 h-2 w-full overflow-hidden rounded-r-sm bg-surface-sunken">
              @if (row.width > 0) {
                <div
                  [class]="barClasses(row.status)"
                  [style.width.%]="row.width"
                  role="presentation"
                ></div>
              }
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class AdminStatusBars {
  readonly buckets = input<readonly OrderStatusBucket[]>([]);
  readonly currency = input('EUR');
  readonly loading = input(false);

  /** Ordine "di vita" dello stato, non l'ordine di arrivo dal backend. */
  protected readonly rows = computed<StatusRow[]>(() => {
    const buckets = this.buckets();
    if (buckets.length === 0) return [];
    const max = buckets.reduce((top, bucket) => Math.max(top, bucket.count), 0);
    const byStatus = new Map(buckets.map((bucket) => [bucket.status, bucket]));
    const ordered = [
      ...ORDER_STATUS_ORDER.filter((status) => byStatus.has(status)).map(
        (status) => byStatus.get(status) as OrderStatusBucket,
      ),
      ...buckets.filter((bucket) => !ORDER_STATUS_ORDER.includes(bucket.status)),
    ];
    return ordered.map((bucket) => ({
      ...bucket,
      width: max === 0 ? 0 : Math.round((bucket.count / max) * 100),
    }));
  });

  protected money(cents: number): string {
    return formatMoney(cents, this.currency());
  }

  protected barClasses(status: OrderStatus): string {
    return `h-full rounded-r-sm ${BAR[orderStatusTone(status)] ?? BAR['neutral']}`;
  }
}
