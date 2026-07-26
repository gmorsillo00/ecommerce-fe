/**
 * Timeline verticale degli `order_events`.
 *
 * Mostra **solo eventi realmente accaduti** (la tabella è append-only ed è l'audit
 * dell'ordine): nessuno step futuro finto, nessuna barra di avanzamento inventata. L'ultimo
 * evento è lo stato corrente ed è evidenziato; i precedenti hanno la spunta.
 *
 * I titoli sono più discorsivi delle etichette di stato («Pagamento confermato» invece di
 * «Pagato») perché qui si racconta una sequenza, non si etichetta una riga di tabella. Il
 * tono di colore resta quello condiviso in `core/utils/labels.ts`, lo stesso dell'admin.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { OrderEvent, OrderStatus } from '../../../core/api/models';
import {
  ACTOR_TYPE_LABELS,
  formatDateTime,
  orderStatusLabel,
  orderStatusTone,
  type StatusTone,
} from '../../../core/utils';

interface TimelineStep {
  readonly title: string;
  readonly message: string | null;
  readonly actor: string;
  readonly createdAt: string;
  readonly when: string;
  readonly tone: StatusTone;
  readonly current: boolean;
}

/** Titoli narrativi della timeline. Fallback: l'etichetta di stato condivisa. */
const TIMELINE_TITLES: Partial<Record<OrderStatus, string>> = {
  pending_payment: 'In attesa di pagamento',
  payment_failed: 'Pagamento rifiutato',
  paid: 'Pagamento confermato',
  processing: 'In preparazione',
  shipped: 'Spedito',
  delivered: 'Consegnato',
  cancelled: 'Ordine annullato',
  refunded: 'Rimborso emesso',
  partially_refunded: 'Rimborso parziale emesso',
};

/** Classi complete per tono: Tailwind legge il sorgente, niente stringhe composte. */
const DOT_DONE: Record<StatusTone, string> = {
  neutral: 'border-subtle bg-surface-sunken text-muted',
  info: 'border-info/30 bg-info-subtle text-info',
  success: 'border-success/30 bg-success-subtle text-success',
  warning: 'border-warning/30 bg-warning-subtle text-warning',
  danger: 'border-danger/30 bg-danger-subtle text-danger',
};

const DOT_CURRENT: Record<StatusTone, string> = {
  neutral: 'border-transparent bg-surface-sunken text-default ring-2 ring-subtle',
  info: 'border-transparent bg-info text-on-info ring-2 ring-info/25',
  success: 'border-transparent bg-success text-on-success ring-2 ring-success/25',
  warning: 'border-transparent bg-warning text-on-warning ring-2 ring-warning/25',
  danger: 'border-transparent bg-danger text-on-danger ring-2 ring-danger/25',
};

@Component({
  selector: 'app-order-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (steps().length === 0) {
      <p class="text-sm text-muted">Nessun evento registrato per questo ordine.</p>
    } @else {
      <ol class="space-y-0">
        @for (step of steps(); track $index) {
          <li class="relative flex gap-4 pb-6 last:pb-0">
            @if (!$last) {
              <span
                class="absolute top-7 bottom-0 left-3.5 w-px -translate-x-1/2 bg-subtle"
                aria-hidden="true"
              ></span>
            }

            <span
              class="relative z-10 mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border"
              [class]="step.current ? dotCurrent[step.tone] : dotDone[step.tone]"
              aria-hidden="true"
            >
              @if (step.current) {
                <span class="size-2 rounded-full bg-current"></span>
              } @else {
                <svg
                  class="size-3.5"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="m3.5 8.5 3 3 6-7" />
                </svg>
              }
            </span>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p class="text-sm font-semibold text-strong">
                  {{ step.title }}
                  @if (step.current) {
                    <span class="ml-1 text-xs font-normal text-muted">· stato attuale</span>
                  }
                </p>
                <time class="text-xs text-muted tabular" [attr.datetime]="step.createdAt">
                  {{ step.when }}
                </time>
              </div>

              @if (step.message) {
                <p class="mt-1 text-sm text-default">{{ step.message }}</p>
              }
              <p class="mt-1 text-xs text-muted">Registrato da: {{ step.actor }}</p>
            </div>
          </li>
        }
      </ol>
    }
  `,
})
export class OrderTimeline {
  readonly events = input.required<readonly OrderEvent[]>();

  protected readonly dotDone = DOT_DONE;
  protected readonly dotCurrent = DOT_CURRENT;

  protected readonly steps = computed<TimelineStep[]>(() => {
    // Ordine cronologico garantito lato client: l'audit arriva già ordinato, ma una
    // timeline che si presenta al contrario per una `ORDER BY` cambiata è un bug caro.
    const events = [...this.events()].sort(
      (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
    );

    return events.map((event, index) => ({
      title:
        event.from_status === null
          ? 'Ordine ricevuto'
          : (TIMELINE_TITLES[event.to_status] ?? orderStatusLabel(event.to_status)),
      message: event.message,
      actor: ACTOR_TYPE_LABELS[event.actor_type] ?? event.actor_type,
      createdAt: event.created_at,
      when: formatDateTime(event.created_at),
      tone: orderStatusTone(event.to_status),
      current: index === events.length - 1,
    }));
  });
}
