/**
 * Cambio di stato di un ordine.
 *
 * Il dialogo offre **solo le transizioni legali** per lo stato corrente (tabella in
 * `docs/ORDER_STATE_MACHINE.md`): un'azione che il backend rifiuterebbe con 409 non deve
 * comparire in interfaccia. Il 409 resta comunque gestito, perché fra il caricamento della
 * pagina e il clic un altro operatore (o un webhook) può aver già spostato l'ordine.
 *
 * Restrizione deliberata: qui non si offre `paid`/`payment_failed` — quelli li decide il
 * webhook del pagamento, la verità sull'incasso non si scrive a mano — né
 * `refunded`/`partially_refunded`, che passano dal dialogo di rimborso perché senza importo
 * e motivo un rimborso non è tracciabile.
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, signal } from '@angular/core';

import { AdminApi } from '../../../core/api/admin.service';
import type { AdminOrderDetail, AdminTransitionInput, OrderStatus } from '../../../core/api/models';
import { ToastStore } from '../../../core/state/toast.store';
import { fieldErrors, orderStatusLabel, toApiError } from '../../../core/utils';
import { UiButton, UiDialog, UiInput, UiRadioGroup, UiTextarea, type UiRadioOption } from '../../../shared/ui';

/** Transizioni che un operatore può richiedere, sottoinsieme di quelle legali. */
const OPERATIONAL_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ['cancelled'],
  payment_failed: ['cancelled'],
  paid: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  partially_refunded: [],
  refunded: [],
  cancelled: [],
};

const DESCRIPTIONS: Partial<Record<OrderStatus, string>> = {
  processing: 'Preso in carico dal magazzino.',
  shipped: 'Affidato al corriere: tracking e vettore obbligatori.',
  delivered: 'Consegna confermata.',
  cancelled: 'Annulla l’ordine e rilascia lo stock. Operazione non reversibile.',
};

@Component({
  selector: 'app-admin-transition-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton, UiDialog, UiInput, UiRadioGroup, UiTextarea],
  template: `
    <ui-dialog
      [(open)]="open"
      size="md"
      title="Cambia stato"
      [description]="'Ordine ' + order().number + ' · ora ' + currentLabel()"
    >
      @if (options().length === 0) {
        <p class="text-sm text-muted">
          Da «{{ currentLabel() }}» non è prevista nessuna transizione operativa. Per un
          rimborso usa l’azione dedicata.
        </p>
      } @else {
        <ui-radio-group
          label="Nuovo stato"
          name="admin-transition"
          card
          [options]="options()"
          [(value)]="target"
        />

        @if (target() === 'shipped') {
          <div class="mt-4 grid gap-3 sm:grid-cols-2">
            <ui-input
              label="Numero di tracking"
              required
              [error]="errors()['tracking_number'] ?? null"
              [(value)]="tracking"
            />
            <ui-input
              label="Vettore"
              required
              placeholder="BRT, Poste Italiane…"
              [error]="errors()['carrier'] ?? null"
              [(value)]="carrier"
            />
          </div>
        }

        <ui-textarea
          class="mt-4"
          label="Nota per il registro"
          hint="Finisce negli eventi dell’ordine, visibile allo staff."
          [rows]="2"
          [maxlength]="200"
          [(value)]="message"
        />
      }

      @if (error(); as message) {
        <p class="mt-4 rounded-lg bg-danger-subtle px-3 py-2 text-sm text-danger" role="alert">
          {{ message }}
        </p>
      }

      <div slot="footer" class="flex justify-end gap-2">
        <ui-button variant="ghost" size="sm" (click)="open.set(false)">Annulla</ui-button>
        <ui-button
          size="sm"
          data-autofocus
          [disabled]="options().length === 0"
          [loading]="saving()"
          (click)="submit()"
        >
          Conferma
        </ui-button>
      </div>
    </ui-dialog>
  `,
})
export class AdminTransitionDialog {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(ToastStore);

  readonly open = model(false);
  readonly order = input.required<AdminOrderDetail>();
  /** Ordine aggiornato dopo una transizione riuscita. */
  readonly updated = output<AdminOrderDetail>();
  /** Lo stato non era più quello atteso: la pagina deve ricaricare. */
  readonly conflict = output<void>();

  protected readonly target = signal<string>('');
  protected readonly tracking = signal('');
  protected readonly carrier = signal('');
  protected readonly message = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});

  protected readonly currentLabel = computed(() => orderStatusLabel(this.order().status));

  protected readonly options = computed<UiRadioOption[]>(() =>
    (OPERATIONAL_TRANSITIONS[this.order().status] ?? []).map((status) => ({
      value: status,
      label: orderStatusLabel(status),
      description: DESCRIPTIONS[status],
    })),
  );

  constructor() {
    // Ogni apertura riparte pulita: nessun residuo del tentativo precedente.
    effect(() => {
      if (!this.open()) return;
      const order = this.order();
      this.target.set(this.options()[0]?.value ?? '');
      this.tracking.set(order.tracking_number ?? '');
      this.carrier.set(order.carrier ?? '');
      this.message.set('');
      this.error.set(null);
      this.errors.set({});
    });
  }

  protected submit(): void {
    const target = this.target() as OrderStatus;
    if (!target || this.saving()) return;

    // Controllo locale prima della rete: il 422 del backend è la rete di sicurezza, non il
    // modo normale di scoprire che manca il tracking.
    if (target === 'shipped') {
      const missing: Record<string, string> = {};
      if (!this.tracking().trim()) missing['tracking_number'] = 'Obbligatorio per la spedizione.';
      if (!this.carrier().trim()) missing['carrier'] = 'Obbligatorio per la spedizione.';
      if (Object.keys(missing).length > 0) {
        this.errors.set(missing);
        this.error.set('Per segnare l’ordine come spedito servono tracking e vettore.');
        return;
      }
    }

    const payload: AdminTransitionInput = { to_status: target };
    if (target === 'shipped') {
      payload.tracking_number = this.tracking().trim();
      payload.carrier = this.carrier().trim();
    }
    const note = this.message().trim();
    if (note) payload.message = note;

    this.saving.set(true);
    this.error.set(null);
    this.errors.set({});

    this.api.transitionOrder(this.order().number, payload).subscribe({
      next: (order) => {
        this.saving.set(false);
        this.open.set(false);
        this.toasts.success('Stato aggiornato', `Ora è «${orderStatusLabel(order.status)}».`);
        this.updated.emit(order);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const info = toApiError(error);
        if (info.code === 'ILLEGAL_TRANSITION') {
          this.error.set(
            `${info.message} Qualcuno potrebbe averlo già spostato: ricarico i dati dell’ordine.`,
          );
          this.conflict.emit();
          return;
        }
        if (info.code === 'TRACKING_REQUIRED' || info.code === 'VALIDATION_ERROR') {
          const fields = fieldErrors(error);
          this.errors.set(
            Object.keys(fields).length > 0
              ? fields
              : { tracking_number: 'Obbligatorio.', carrier: 'Obbligatorio.' },
          );
          this.error.set(info.message);
          return;
        }
        this.error.set(info.message);
      },
    });
  }
}
