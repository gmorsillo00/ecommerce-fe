/**
 * Timeline degli `order_events`: chi ha fatto cosa e quando.
 *
 * È il registro di audit dell'ordine (append-only lato backend): si legge dal più recente al
 * più vecchio, perché la domanda di chi apre un ordine è «che cosa è successo adesso».
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { OrderEvent } from '../../../core/api/models';
import { ACTOR_TYPE_LABELS, formatDateTime, orderStatusLabel, orderStatusTone } from '../../../core/utils';

const DOT: Record<string, string> = {
  neutral: 'bg-muted',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

@Component({
  selector: 'app-admin-order-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (rows().length === 0) {
      <p class="text-sm text-muted">Nessun evento registrato.</p>
    } @else {
      <ol class="text-sm">
        @for (row of rows(); track row.key) {
          <li class="grid grid-cols-[0.75rem_1fr] gap-x-3">
            <span class="relative flex justify-center">
              @if (!row.last) {
                <span class="absolute top-2 bottom-0 w-px bg-subtle" aria-hidden="true"></span>
              }
              <span [class]="dotClasses(row)" aria-hidden="true"></span>
            </span>

            <div [class]="row.last ? 'pb-0' : 'pb-4'">
              <p class="font-medium text-strong">{{ row.title }}</p>
              @if (row.message) {
                <p class="text-default">{{ row.message }}</p>
              }
              <p class="text-xs text-muted">
                <time [attr.datetime]="row.iso">{{ row.when }}</time>
                <span aria-hidden="true">·</span>
                {{ row.actor }}
              </p>
            </div>
          </li>
        }
      </ol>
    }
  `,
})
export class AdminOrderTimeline {
  readonly events = input<readonly OrderEvent[]>([]);

  protected readonly rows = computed(() => {
    const events = [...this.events()].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return events.map((event, index) => ({
      key: `${event.created_at}-${event.to_status}-${index}`,
      title: event.from_status
        ? `${orderStatusLabel(event.from_status)} → ${orderStatusLabel(event.to_status)}`
        : orderStatusLabel(event.to_status),
      message: event.message,
      when: formatDateTime(event.created_at),
      iso: event.created_at,
      actor: ACTOR_TYPE_LABELS[event.actor_type] ?? event.actor_type,
      tone: orderStatusTone(event.to_status),
      first: index === 0,
      last: index === events.length - 1,
    }));
  });

  protected dotClasses(row: { tone: string; first: boolean }): string {
    return [
      'relative mt-1.5 size-3 shrink-0 rounded-full ring-2 ring-surface-raised',
      DOT[row.tone] ?? DOT['neutral'],
      row.first ? 'ring-brand/30' : '',
    ].join(' ');
  }
}
