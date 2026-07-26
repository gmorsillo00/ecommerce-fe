/**
 * Stato di un ordine come etichetta: testo italiano da `core/utils/labels` e tono dal
 * medesimo posto, così lo stesso stato ha lo stesso colore nell'area cliente e qui.
 * Il colore non porta mai l'informazione da solo: il testo c'è sempre.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { OrderStatus, PaymentStatus } from '../../../core/api/models';
import { orderStatusLabel, orderStatusTone, paymentStatusLabel } from '../../../core/utils';
import { UiBadge } from '../../../shared/ui';

@Component({
  selector: 'app-admin-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiBadge],
  host: { class: 'inline-flex' },
  template: `
    <ui-badge [tone]="tone()" [size]="size()" dot>{{ label() }}</ui-badge>
  `,
})
export class AdminStatusBadge {
  readonly status = input.required<OrderStatus>();
  readonly size = input<'sm' | 'md'>('sm');

  protected readonly label = computed(() => orderStatusLabel(this.status()));
  protected readonly tone = computed(() => orderStatusTone(this.status()));
}

/**
 * Stato del pagamento: tono neutro salvo il rifiuto. È un'informazione di supporto,
 * non deve competere con lo stato dell'ordine.
 */
@Component({
  selector: 'app-admin-payment-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiBadge],
  host: { class: 'inline-flex' },
  template: `
    <ui-badge [tone]="tone()" size="sm">{{ label() }}</ui-badge>
  `,
})
export class AdminPaymentBadge {
  readonly status = input.required<PaymentStatus | null>();

  protected readonly label = computed(() => {
    const status = this.status();
    return status === null ? 'Nessun pagamento' : paymentStatusLabel(status);
  });

  protected readonly tone = computed(() => {
    switch (this.status()) {
      case 'succeeded':
        return 'success' as const;
      case 'failed':
        return 'danger' as const;
      case 'requires_action':
      case 'requires_payment':
      case 'processing':
        return 'warning' as const;
      default:
        return 'neutral' as const;
    }
  });
}
