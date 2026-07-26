/**
 * Riquadro KPI della dashboard: `ui-stat-card` più la regola che il contratto impone sui
 * confronti.
 *
 * Il backend manda `*_delta_pct: null` quando il periodo precedente è a zero — dividere per
 * zero non dà "+∞%", dà **nessun confronto**. In quel caso qui compare un trattino con la
 * spiegazione per gli screen reader, mai una percentuale inventata.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { UiSkeleton, UiStatCard } from '../../../shared/ui';

@Component({
  selector: 'app-admin-kpi-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiStatCard, UiSkeleton],
  host: { class: 'block' },
  template: `
    @if (loading() && value() === null) {
      <div class="rounded-xl border border-subtle bg-surface-raised p-4 shadow-xs sm:p-5">
        <ui-skeleton [lines]="1" width="55%" />
        <ui-skeleton variant="rect" height="1.75rem" width="70%" class="mt-3" />
        <ui-skeleton [lines]="1" width="40%" class="mt-3" />
      </div>
    } @else {
      <ui-stat-card
        [label]="label()"
        [value]="value() ?? '—'"
        [delta]="delta()"
        [deltaCaption]="delta() === null ? null : comparison()"
        [invertDelta]="invertDelta()"
        [sparkline]="sparkline()"
        [class.opacity-60]="loading()"
        class="h-full transition-opacity duration-200 motion-reduce:transition-none"
      >
        <span slot="icon" class="text-xs font-medium text-muted">
          {{ fallback() }}
          <span class="sr-only">{{ fallbackHint() }}</span>
        </span>
      </ui-stat-card>
    }
  `,
})
export class AdminKpiCard {
  readonly label = input('');
  /** Valore già formattato: la formattazione del denaro sta negli helper, non nei template. */
  readonly value = input<string | null>(null);
  readonly delta = input<number | null>(null);
  readonly comparison = input('vs periodo precedente');
  readonly invertDelta = input(false);
  readonly sparkline = input<readonly number[] | null>(null);
  readonly loading = input(false);

  /** Trattino al posto della variazione quando il confronto non è possibile. */
  protected readonly fallback = computed(() => (this.delta() === null ? '—' : ''));

  protected readonly fallbackHint = computed(() =>
    this.delta() === null ? `Confronto ${this.comparison()} non disponibile` : '',
  );
}
