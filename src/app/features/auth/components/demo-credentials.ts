/**
 * Riquadro delle credenziali di prova.
 *
 * Questo negozio è un ambiente dimostrativo: chi arriva sulla pagina di accesso non ha un
 * account e senza queste due righe non potrebbe vedere l'area cliente. Il bottone compila i
 * campi invece di lasciare all'utente il copia-e-incolla.
 */
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { UiBadge, UiButton } from '../../../shared/ui';

@Component({
  selector: 'app-demo-credentials',
  imports: [UiBadge, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="rounded-xl border border-dashed border-subtle bg-surface-sunken p-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-xs font-semibold tracking-wide text-muted uppercase">
            Credenziali demo
          </p>
          <p class="mt-1 text-sm text-default">{{ description() }}</p>
        </div>
        <ui-badge tone="info" size="sm">Ambiente di prova</ui-badge>
      </div>

      <dl class="mt-3 space-y-1.5 border-t border-subtle pt-3 text-sm">
        <div class="flex items-baseline justify-between gap-3">
          <dt class="text-muted">Email</dt>
          <dd class="truncate font-mono text-xs text-strong sm:text-sm">{{ email() }}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-3">
          <dt class="text-muted">Password</dt>
          <dd class="font-mono text-xs text-strong sm:text-sm">{{ password() }}</dd>
        </div>
      </dl>

      <div class="mt-3">
        <ui-button variant="secondary" size="sm" fullWidth (click)="fill.emit()">
          Compila i campi
        </ui-button>
      </div>
    </div>
  `,
})
export class DemoCredentials {
  readonly email = input('cliente@alba.test');
  readonly password = input('Cliente1234');
  readonly description = input('Account cliente già popolato di ordini, indirizzi e recensioni.');

  /** Chiede alla pagina di riempire il form con queste credenziali. */
  readonly fill = output<void>();
}
