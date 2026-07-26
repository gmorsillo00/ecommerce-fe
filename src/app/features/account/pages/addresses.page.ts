/**
 * Rubrica degli indirizzi (`/api/v1/profile/addresses`).
 *
 * Creazione e modifica passano dallo stesso dialog (`AddressFormDialog`): un form solo,
 * validato una volta sola. L'eliminazione chiede conferma perché non è reversibile.
 *
 * Impostare un predefinito è un `PATCH` con `is_default_shipping`/`is_default_billing`: il
 * backend si occupa di togliere il flag all'indirizzo che lo aveva prima, quindi dopo la
 * risposta si **rilegge l'elenco** invece di aggiornare a mano la riga toccata — sarebbe
 * l'unico modo di mostrare due predefiniti insieme.
 */
import { ChangeDetectionStrategy, Component, afterNextRender, computed, inject, signal } from '@angular/core';

import { ProfileApi } from '../../../core/api/profile.service';
import type { Address, AddressCreateInput, AddressUpdateInput, Uuid } from '../../../core/api/models';
import { ToastStore } from '../../../core/state/toast.store';
import { pluralize, toApiError, type ApiErrorInfo } from '../../../core/utils';
import { UiButton, UiEmptyState, UiSkeleton } from '../../../shared/ui';
import { AddressCard } from '../components/address-card';
import { AddressFormDialog } from '../components/address-form-dialog';
import { ConfirmDialog } from '../components/confirm-dialog';

@Component({
  selector: 'app-addresses',
  imports: [
    AddressCard,
    AddressFormDialog,
    ConfirmDialog,
    UiButton,
    UiEmptyState,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-xl tracking-tight sm:text-2xl">I miei indirizzi</h2>
        <p class="mt-1 text-sm text-muted">
          @if (addresses().length > 0) {
            {{ addresses().length }} {{ pluralizeAddresses(addresses().length) }} in rubrica ·
            si ripresentano da soli alla cassa
          } @else {
            Salva gli indirizzi che usi più spesso: alla cassa saranno già pronti.
          }
        </p>
      </div>

      @if (addresses().length > 0) {
        <ui-button variant="secondary" (click)="openCreate()">Nuovo indirizzo</ui-button>
      }
    </div>

    @if (loading() && addresses().length === 0) {
      <div class="mt-6 grid gap-4 sm:grid-cols-2">
        <ui-skeleton variant="rect" height="12rem" />
        <ui-skeleton variant="rect" height="12rem" />
      </div>
    } @else if (error(); as info) {
      <div
        class="mt-6 rounded-xl border border-danger/20 bg-danger-subtle p-5 text-sm text-danger"
        role="alert"
      >
        <p class="font-medium">Non riusciamo a caricare la rubrica.</p>
        <p class="mt-1">{{ info.message }}</p>
        <div class="mt-4">
          <ui-button variant="secondary" size="sm" (click)="load()">Riprova</ui-button>
        </div>
      </div>
    } @else if (addresses().length === 0) {
      <div class="mt-6">
        <ui-empty-state
          title="Nessun indirizzo salvato"
          description="Aggiungi il primo indirizzo: lo troverai già compilato al checkout, con la possibilità di cambiarlo."
        >
          <ui-button slot="action" (click)="openCreate()">Aggiungi indirizzo</ui-button>
        </ui-empty-state>
      </div>
    } @else {
      <ul class="mt-6 grid gap-4 sm:grid-cols-2" [class.opacity-60]="busy()">
        @for (address of addresses(); track address.id) {
          <li>
            <app-address-card
              [address]="address"
              (edit)="openEdit(address)"
              (remove)="openDelete(address)"
              (setDefaultShipping)="setDefault(address, 'shipping')"
              (setDefaultBilling)="setDefault(address, 'billing')"
            />
          </li>
        }
      </ul>
    }

    <!-- Creazione / modifica -->
    <app-address-form-dialog
      [(open)]="formOpen"
      [address]="editing()"
      [saving]="saving()"
      [errorMessage]="formError()"
      (save)="save($event)"
    />

    <!-- Conferma dell'eliminazione -->
    <app-confirm-dialog
      [(open)]="deleteOpen"
      title="Eliminare l'indirizzo?"
      confirmLabel="Elimina"
      cancelLabel="Annulla"
      destructive
      [loading]="deleting()"
      [errorMessage]="deleteError()"
      (confirm)="confirmDelete()"
    >
      @if (pendingDelete(); as address) {
        <p>
          Stai eliminando l'indirizzo di
          <span class="font-medium text-strong">{{ address.first_name }} {{ address.last_name }}</span>
          in {{ address.line1 }}, {{ address.city }}.
        </p>
        <p class="mt-2 text-muted">
          Gli ordini già effettuati non cambiano: conservano una copia dell'indirizzo usato al
          momento della spedizione.
        </p>
      }
    </app-confirm-dialog>
  `,
})
export class AddressesPage {
  private readonly api = inject(ProfileApi);
  private readonly toasts = inject(ToastStore);

  protected readonly pluralizeAddresses = (count: number) =>
    pluralize(count, 'indirizzo', 'indirizzi');

  private readonly _addresses = signal<readonly Address[]>([]);

  protected readonly addresses = this._addresses.asReadonly();
  /** `true` dal primo rendering: `load()` parte in `afterNextRender`, e senza questo per un
   *  frame si vedrebbe «nessun indirizzo salvato». */
  protected readonly loading = signal(true);
  protected readonly error = signal<ApiErrorInfo | null>(null);

  // Dialog di creazione/modifica
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Address | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);

  // Dialog di eliminazione
  protected readonly deleteOpen = signal(false);
  protected readonly pendingDelete = signal<Address | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  /** Qualunque operazione in corso: l'elenco si attenua invece di sparire. */
  protected readonly busy = computed(() => this.loading() || this.saving() || this.deleting());

  constructor() {
    // `/account/**` è client-side: la chiamata autenticata non parte durante l'SSR.
    afterNextRender(() => this.load());
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listAddresses().subscribe({
      next: (response) => {
        this._addresses.set(this.sort(response.items));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(toApiError(error));
        this.loading.set(false);
      },
    });
  }

  // ── Creazione e modifica ──────────────────────────────────────────────

  protected openCreate(): void {
    this.editing.set(null);
    this.formError.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(address: Address): void {
    this.editing.set(address);
    this.formError.set(null);
    this.formOpen.set(true);
  }

  protected save(input: AddressCreateInput): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.formError.set(null);

    const editing = this.editing();
    const request = editing
      ? this.api.updateAddress(editing.id, input as AddressUpdateInput)
      : this.api.createAddress(input);

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.editing.set(null);
        this.toasts.success(
          editing ? 'Indirizzo aggiornato' : 'Indirizzo aggiunto',
          input.is_default_shipping ? 'È il tuo nuovo indirizzo di spedizione predefinito.' : undefined,
        );
        // I flag «predefinito» sono esclusivi lato server: si rilegge tutto l'elenco.
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(this.describe(error));
      },
    });
  }

  // ── Predefiniti ───────────────────────────────────────────────────────

  protected setDefault(address: Address, kind: 'shipping' | 'billing'): void {
    if (this.saving()) return;
    this.saving.set(true);

    const patch: AddressUpdateInput =
      kind === 'shipping' ? { is_default_shipping: true } : { is_default_billing: true };

    this.api.updateAddress(address.id, patch).subscribe({
      next: () => {
        this.saving.set(false);
        this.toasts.success(
          kind === 'shipping'
            ? 'Indirizzo di spedizione predefinito aggiornato'
            : 'Indirizzo di fatturazione predefinito aggiornato',
        );
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toasts.error('Modifica non salvata', this.describe(error));
      },
    });
  }

  // ── Eliminazione ──────────────────────────────────────────────────────

  protected openDelete(address: Address): void {
    this.pendingDelete.set(address);
    this.deleteError.set(null);
    this.deleteOpen.set(true);
  }

  protected confirmDelete(): void {
    const address = this.pendingDelete();
    if (!address || this.deleting()) return;

    this.deleting.set(true);
    this.deleteError.set(null);

    this.api.deleteAddress(address.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteOpen.set(false);
        this.pendingDelete.set(null);
        this.removeLocal(address.id);
        this.toasts.info('Indirizzo eliminato');
      },
      error: (error: unknown) => {
        this.deleting.set(false);
        this.deleteError.set(this.describe(error));
      },
    });
  }

  // ── Interno ───────────────────────────────────────────────────────────

  private removeLocal(id: Uuid): void {
    this._addresses.update((list) => list.filter((address) => address.id !== id));
  }

  /** Predefiniti in cima, poi per data di creazione: l'ordine non deve ballare a ogni load. */
  private sort(items: readonly Address[]): Address[] {
    const rank = (address: Address): number =>
      (address.is_default_shipping ? 0 : 1) + (address.is_default_billing ? 0 : 1);
    return [...items].sort((a, b) => {
      const byRank = rank(a) - rank(b);
      if (byRank !== 0) return byRank;
      return (a.created_at ?? '').localeCompare(b.created_at ?? '');
    });
  }

  private describe(error: unknown): string {
    const info = toApiError(error);
    if (info.code === 'VALIDATION_ERROR') {
      return 'Alcuni dati non sono validi: controlla CAP, provincia e campi obbligatori.';
    }
    return info.message;
  }
}
