/**
 * Badge dello stato di un ordine.
 *
 * Etichetta e tono arrivano da `core/utils/labels.ts` (`ORDER_STATUS_LABELS` /
 * `ORDER_STATUS_TONES`): sono le stesse tabelle che usa l'area di amministrazione, quindi
 * «Spedito» è dello stesso colore in tutte le schermate. Un `Record` locale qui significherebbe
 * due verità e, prima o poi, due colori diversi per lo stesso stato.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { OrderStatus } from '../../../core/api/models';
import { orderStatusLabel, orderStatusTone } from '../../../core/utils';
import { UiBadge } from '../../../shared/ui';

@Component({
  selector: 'app-order-status-badge',
  imports: [UiBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `<ui-badge [tone]="tone()" [size]="size()" dot>{{ label() }}</ui-badge>`,
})
export class OrderStatusBadge {
  readonly status = input.required<OrderStatus>();
  readonly size = input<'sm' | 'md'>('md');

  protected readonly label = computed(() => orderStatusLabel(this.status()));
  protected readonly tone = computed(() => orderStatusTone(this.status()));
}
