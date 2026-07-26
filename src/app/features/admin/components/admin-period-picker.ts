/**
 * Selettore del periodo di analisi: un solo controllo per tutta l'area admin.
 *
 * Preset come righe di un gruppo segmentato (nessuno combatte con un calendario per dire
 * "ultimi 30 giorni") e l'intervallo personalizzato dietro i due campi data, applicato con
 * un pulsante: cambiare `from` e `to` uno alla volta farebbe partire una richiesta con
 * l'intervallo a metà.
 *
 * Le date mostrate sono **inclusive** ai due estremi; la conversione al `to` esclusivo del
 * contratto la fa `AdminStore`.
 */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { UiButton, uiControlClasses } from '../../../shared/ui';
import { ADMIN_PERIOD_PRESETS, AdminStore, type AdminPeriodPreset } from '../admin.store';

@Component({
  selector: 'app-admin-period-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton],
  host: { class: 'flex flex-wrap items-center gap-2' },
  template: `
    <div
      class="inline-flex items-center rounded-lg border border-subtle bg-surface-raised p-0.5 shadow-xs"
      role="group"
      aria-label="Periodo di analisi"
    >
      @for (option of presets; track option.id) {
        <button
          type="button"
          [class]="tabClasses(option.id)"
          [attr.aria-pressed]="store.preset() === option.id"
          (click)="select(option.id)"
        >
          {{ option.label }}
        </button>
      }
    </div>

    @if (store.preset() === 'custom') {
      <div class="flex flex-wrap items-center gap-2">
        <label class="sr-only" [attr.for]="fromId">Dal giorno</label>
        <input
          [id]="fromId"
          type="date"
          [class]="dateClasses"
          [value]="from()"
          [max]="to()"
          (change)="onFrom($event)"
        />
        <span class="text-xs text-muted" aria-hidden="true">→</span>
        <label class="sr-only" [attr.for]="toId">Al giorno</label>
        <input
          [id]="toId"
          type="date"
          [class]="dateClasses"
          [value]="to()"
          [min]="from()"
          (change)="onTo($event)"
        />
        <ui-button size="sm" variant="secondary" [disabled]="!canApply()" (click)="apply()">
          Applica
        </ui-button>
      </div>
    }

    <p class="text-xs text-muted">
      <span class="sr-only">Periodo selezionato:</span>
      {{ store.rangeLabel() }}
    </p>
  `,
})
export class AdminPeriodPicker {
  protected readonly store = inject(AdminStore);
  protected readonly presets = ADMIN_PERIOD_PRESETS;

  protected readonly fromId = 'admin-period-from';
  protected readonly toId = 'admin-period-to';
  protected readonly dateClasses = uiControlClasses({ size: 'sm', invalid: false, extra: 'w-40' });

  /** Bozza locale: diventa il periodo dell'area solo con «Applica». */
  private readonly draftFrom = signal<string | null>(null);
  private readonly draftTo = signal<string | null>(null);

  protected readonly from = computed(() => this.draftFrom() ?? this.store.range().from);
  protected readonly to = computed(() => this.draftTo() ?? this.store.displayTo());

  protected readonly canApply = computed(() => {
    const from = this.from();
    const to = this.to();
    if (!from || !to || from > to) return false;
    return from !== this.store.range().from || to !== this.store.displayTo();
  });

  protected select(preset: AdminPeriodPreset): void {
    this.draftFrom.set(null);
    this.draftTo.set(null);
    this.store.setPreset(preset);
  }

  protected onFrom(event: Event): void {
    this.draftFrom.set((event.target as HTMLInputElement).value);
  }

  protected onTo(event: Event): void {
    this.draftTo.set((event.target as HTMLInputElement).value);
  }

  protected apply(): void {
    const from = this.from();
    const to = this.to();
    if (!from || !to) return;
    this.store.setCustomRange(from, to);
    this.draftFrom.set(null);
    this.draftTo.set(null);
  }

  protected tabClasses(preset: AdminPeriodPreset): string {
    const active = this.store.preset() === preset;
    return [
      'rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-ring motion-reduce:transition-none',
      active
        ? 'bg-brand text-on-brand shadow-xs'
        : 'text-muted hover:bg-surface-sunken hover:text-strong',
    ].join(' ');
  }
}
