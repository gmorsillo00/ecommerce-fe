/**
 * Ordinamento della lista. Select nativa (via `ui-select`): sul telefono apre il picker di
 * sistema, che è sempre meglio di un menu disegnato a mano.
 *
 * Le opzioni arrivano da fuori perché `relevance` esiste solo quando è in corso una ricerca:
 * offrirlo sempre porterebbe a un 422 dal backend.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { ProductSort } from '../../../core/api/models';
import { UiSelect, type UiSelectOption } from '../../../shared/ui';

@Component({
  selector: 'app-sort-select',
  imports: [UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ui-select
      label="Ordina per"
      labelHidden
      size="sm"
      [options]="selectOptions()"
      [value]="value()"
      (valueChange)="changed.emit($event)"
    />
  `,
})
export class SortSelect {
  readonly options = input<readonly { value: ProductSort; label: string }[]>([]);
  readonly value = input<ProductSort>('newest');

  readonly changed = output<string>();

  protected readonly selectOptions = computed<UiSelectOption[]>(() =>
    this.options().map((option) => ({ value: option.value, label: option.label })),
  );
}
