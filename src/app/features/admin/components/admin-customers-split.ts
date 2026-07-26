/**
 * Clienti nuovi contro ricorrenti, più LTV medio e i migliori clienti del periodo.
 *
 * Sulla scelta dei colori: due passi **della stessa tinta** (brand pieno e brand al 40%),
 * non due tinte diverse. I toni di stato del tema (verde/arancio/rosso) non passano il
 * controllo di separazione per daltonismo se usati come palette categoriale — sono riservati
 * agli stati, dove accanto c'è sempre un'etichetta. Qui la differenza di chiarezza si legge
 * anche in scala di grigi, e ogni segmento ha comunque il suo quadratino con il nome.
 *
 * Definizioni (dal contratto): *nuovo* = primo ordine nel periodo; *ricorrente* = aveva già
 * ordinato prima. `avg_ltv_cents` = incasso totale / clienti distinti.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { AdminCustomersStats } from '../../../core/api/models';
import { formatMoney } from '../../../core/utils';
import { UiSkeleton } from '../../../shared/ui';

@Component({
  selector: 'app-admin-customers-split',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiSkeleton],
  host: { class: 'block' },
  template: `
    @if (loading() && stats() === null) {
      <ui-skeleton [lines]="5" />
    } @else if (stats(); as data) {
      <div
        [class]="loading() ? 'opacity-60 transition-opacity duration-200' : 'transition-opacity duration-200'"
      >
        @if (total() > 0) {
          <div class="flex h-2.5 w-full gap-0.5" role="presentation">
            @if (data.new_customers > 0) {
              <span class="h-full rounded-r-sm bg-brand" [style.width.%]="newWidth()"></span>
            }
            @if (data.returning_customers > 0) {
              <span class="h-full rounded-r-sm bg-brand/40" [style.width.%]="100 - newWidth()"></span>
            }
          </div>
        } @else {
          <div class="h-2.5 w-full rounded-r-sm bg-surface-sunken"></div>
        }

        <dl class="mt-3 grid grid-cols-2 gap-3">
          <div>
            <dt class="flex items-center gap-1.5 text-xs text-muted">
              <span class="size-2 shrink-0 rounded-full bg-brand" aria-hidden="true"></span>
              Nuovi
            </dt>
            <dd class="mt-0.5 text-lg font-semibold text-strong tabular">
              {{ data.new_customers }}
              @if (total() > 0) {
                <span class="text-xs font-normal text-muted">{{ newWidth() }}%</span>
              }
            </dd>
          </div>
          <div>
            <dt class="flex items-center gap-1.5 text-xs text-muted">
              <span class="size-2 shrink-0 rounded-full bg-brand/40" aria-hidden="true"></span>
              Ricorrenti
            </dt>
            <dd class="mt-0.5 text-lg font-semibold text-strong tabular">
              {{ data.returning_customers }}
              @if (total() > 0) {
                <span class="text-xs font-normal text-muted">{{ 100 - newWidth() }}%</span>
              }
            </dd>
          </div>
        </dl>

        <p class="mt-3 border-t border-subtle pt-3 text-xs text-muted">
          LTV medio
          <span class="ml-1 font-semibold text-strong tabular">{{ money(data.avg_ltv_cents) }}</span>
          <span class="block">Incasso totale diviso i clienti distinti del periodo.</span>
        </p>

        @if (data.top.length > 0) {
          <p class="mt-3 text-xs font-medium tracking-wide text-muted uppercase">Migliori clienti</p>
          <ul class="mt-1.5 divide-y divide-subtle">
            @for (customer of data.top.slice(0, 5); track customer.user_id) {
              <li class="flex items-center justify-between gap-3 py-1.5">
                <span class="min-w-0">
                  <span class="block truncate text-sm text-strong">{{ customer.full_name }}</span>
                  <span class="block truncate text-xs text-muted">{{ customer.email }}</span>
                </span>
                <span class="shrink-0 text-right">
                  <span class="block text-sm font-semibold text-strong tabular">{{
                    money(customer.total_spent_cents)
                  }}</span>
                  <span class="block text-xs text-muted tabular"
                    >{{ customer.orders_count }}
                    {{ customer.orders_count === 1 ? 'ordine' : 'ordini' }}</span
                  >
                </span>
              </li>
            }
          </ul>
        }
      </div>
    } @else {
      <p class="py-6 text-center text-sm text-muted">Dati sui clienti non disponibili.</p>
    }
  `,
})
export class AdminCustomersSplit {
  readonly stats = input<AdminCustomersStats | null>(null);
  readonly currency = input('EUR');
  readonly loading = input(false);

  protected readonly total = computed(() => {
    const data = this.stats();
    return data === null ? 0 : data.new_customers + data.returning_customers;
  });

  protected readonly newWidth = computed(() => {
    const data = this.stats();
    const total = this.total();
    if (data === null || total === 0) return 0;
    return Math.round((data.new_customers / total) * 100);
  });

  protected money(cents: number): string {
    return formatMoney(cents, this.currency());
  }
}
