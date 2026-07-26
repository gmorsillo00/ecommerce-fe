/**
 * Rimborso di un ordine, totale o parziale.
 *
 * Regole rispettate:
 * - il residuo rimborsabile è sempre in vista (`totale − già rimborsato`) e l'importo non può
 *   superarlo: il pulsante resta disabilitato, così l'errore lo si evita invece di leggerlo;
 * - il motivo è obbligatorio (lo chiede il contratto e serve a chi legge il registro fra sei
 *   mesi);
 * - il denaro entra come euro digitati e parte come **interi in centesimi**: nessun float
 *   raggiunge l'API;
 * - se il backend risponde 409 perché il rimborsabile reale è più basso (l'incassato può
 *   essere inferiore al totale dell'ordine), il residuo mostrato si allinea alla sua risposta.
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, signal } from '@angular/core';

import { AdminApi } from '../../../core/api/admin.service';
import type { AdminOrderDetail, AdminRefundInput } from '../../../core/api/models';
import { ToastStore } from '../../../core/state/toast.store';
import { formatMoney, toApiError } from '../../../core/utils';
import { UiButton, UiDialog, UiInput, UiRadioGroup, UiTextarea, type UiRadioOption } from '../../../shared/ui';

/**
 * Euro digitati → centesimi interi. `1.234,56` e `1234.56` sono entrambi validi: se c'è una
 * virgola il punto è separatore di migliaia, altrimenti è il separatore decimale.
 */
export function parseEuroToCents(raw: string): number | null {
  let value = raw.trim().replace(/\s/g, '').replace(/€/g, '');
  if (!value) return null;
  if (value.includes(',')) value = value.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}

@Component({
  selector: 'app-admin-refund-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton, UiDialog, UiInput, UiRadioGroup, UiTextarea],
  template: `
    <ui-dialog
      [(open)]="open"
      size="md"
      title="Rimborsa"
      [description]="'Ordine ' + order().number"
    >
      <dl class="grid grid-cols-3 gap-2 rounded-lg bg-surface-sunken px-3 py-2 text-center">
        <div>
          <dt class="text-xs text-muted">Totale</dt>
          <dd class="text-sm font-semibold text-strong tabular">{{ money(order().total_cents) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted">Già rimborsato</dt>
          <dd class="text-sm font-semibold text-strong tabular">
            {{ money(order().refunded_total_cents) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-muted">Residuo</dt>
          <dd class="text-sm font-semibold text-brand tabular">{{ money(refundable()) }}</dd>
        </div>
      </dl>

      @if (refundable() <= 0) {
        <p class="mt-4 text-sm text-muted">Questo ordine è già rimborsato per intero.</p>
      } @else {
        <ui-radio-group
          class="mt-4"
          label="Tipo di rimborso"
          name="admin-refund-kind"
          [options]="kindOptions()"
          [(value)]="kind"
        />

        @if (kind() === 'partial') {
          <ui-input
            class="mt-3"
            label="Importo in euro"
            inputmode="decimal"
            placeholder="0,00"
            [hint]="'Massimo ' + money(refundable())"
            [error]="amountError()"
            [(value)]="amount"
          />
        }

        <ui-textarea
          class="mt-3"
          label="Motivo"
          required
          hint="Resta nel registro dell’ordine."
          [rows]="2"
          [maxlength]="200"
          [error]="reasonError()"
          [(value)]="reason"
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
          variant="danger"
          size="sm"
          data-autofocus
          [disabled]="!canSubmit()"
          [loading]="saving()"
          (click)="submit()"
        >
          Rimborsa {{ money(effectiveAmount()) }}
        </ui-button>
      </div>
    </ui-dialog>
  `,
})
export class AdminRefundDialog {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(ToastStore);

  readonly open = model(false);
  readonly order = input.required<AdminOrderDetail>();
  readonly updated = output<AdminOrderDetail>();

  protected readonly kind = signal<string>('full');
  protected readonly amount = signal('');
  protected readonly reason = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly touched = signal(false);
  /** Residuo dichiarato dal backend in un 409: vince su quello calcolato qui. */
  private readonly serverRefundable = signal<number | null>(null);

  protected readonly refundable = computed(() => {
    const fromServer = this.serverRefundable();
    if (fromServer !== null) return fromServer;
    const order = this.order();
    return Math.max(0, order.total_cents - order.refunded_total_cents);
  });

  protected readonly kindOptions = computed<UiRadioOption[]>(() => [
    { value: 'full', label: 'Totale', description: `Rimborsa ${this.money(this.refundable())}` },
    { value: 'partial', label: 'Parziale', description: 'Scegli l’importo da restituire' },
  ]);

  private readonly parsedAmount = computed(() =>
    this.kind() === 'full' ? this.refundable() : parseEuroToCents(this.amount()),
  );

  protected readonly effectiveAmount = computed(() => this.parsedAmount() ?? 0);

  protected readonly amountError = computed(() => {
    if (this.kind() !== 'partial' || !this.touched()) return null;
    const parsed = this.parsedAmount();
    if (parsed === null) return 'Importo non valido: usa cifre e virgola, es. 12,50.';
    if (parsed <= 0) return 'L’importo deve essere maggiore di zero.';
    if (parsed > this.refundable()) return `Non può superare ${this.money(this.refundable())}.`;
    return null;
  });

  protected readonly reasonError = computed(() =>
    this.touched() && !this.reason().trim() ? 'Il motivo è obbligatorio.' : null,
  );

  protected readonly canSubmit = computed(() => {
    if (this.refundable() <= 0) return false;
    if (!this.reason().trim()) return false;
    const parsed = this.parsedAmount();
    return parsed !== null && parsed > 0 && parsed <= this.refundable();
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.kind.set('full');
      this.amount.set('');
      this.reason.set('');
      this.error.set(null);
      this.touched.set(false);
      this.serverRefundable.set(null);
    });
  }

  protected money(cents: number): string {
    return formatMoney(cents, this.order().currency);
  }

  protected submit(): void {
    this.touched.set(true);
    if (!this.canSubmit() || this.saving()) return;

    const payload: AdminRefundInput = { reason: this.reason().trim() };
    // Rimborso totale: `amount_cents` omesso, così è il backend a decidere la cifra esatta.
    if (this.kind() === 'partial') payload.amount_cents = this.effectiveAmount();

    this.saving.set(true);
    this.error.set(null);

    this.api.refundOrder(this.order().number, payload).subscribe({
      next: (order) => {
        this.saving.set(false);
        this.open.set(false);
        this.toasts.success('Rimborso registrato', formatMoney(order.refunded_total_cents, order.currency) + ' rimborsati in totale.');
        this.updated.emit(order);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const info = toApiError(error);
        const details = info.details as { refundable_cents?: number } | undefined;
        if (typeof details?.refundable_cents === 'number') {
          this.serverRefundable.set(details.refundable_cents);
          this.error.set(
            `${info.message} Rimborsabile ora: ${this.money(details.refundable_cents)}.`,
          );
          return;
        }
        this.error.set(info.message);
      },
    });
  }
}
