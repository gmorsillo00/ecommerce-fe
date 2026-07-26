/**
 * Guscio dell'area amministrativa: navigazione laterale, testata con il selettore di periodo
 * condiviso e via d'uscita verso la vitrina.
 *
 * Perché è visivamente diverso dal negozio: questo è uno strumento di lavoro. Fondo affossato
 * invece del gesso della vitrina, larghezza piena invece del `container-page`, testo `text-sm`
 * e spaziature ridotte. Chi passa qui otto ore vuole vedere più righe, non più aria.
 *
 * Il periodo vive in `AdminStore`, non nell'URL: cambiarlo non deve riscrivere la cronologia
 * del browser a ogni clic. Le pagine lo leggono dallo store, così i numeri di dashboard e
 * liste raccontano sempre lo stesso intervallo.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthStore } from '../../../core/state/auth.store';
import { AdminStore } from '../admin.store';
import { AdminPeriodPicker } from '../components/admin-period-picker';

interface AdminNavItem {
  path: string;
  label: string;
  /** Traccia dell'icona: viewBox 24x24, tratto 1.6. */
  icon: string;
}

const NAV: readonly AdminNavItem[] = [
  {
    path: 'dashboard',
    label: 'Dashboard',
    icon: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6V11h-6v9Zm0-11h6V4h-6v5Z',
  },
  { path: 'ordini', label: 'Ordini', icon: 'M4 7h16M4 12h16M4 17h10' },
  {
    path: 'prodotti',
    label: 'Prodotti',
    icon: 'M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7Zm0 0 8 4.5 8-4.5M12 13v7',
  },
  {
    path: 'clienti',
    label: 'Clienti',
    icon: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5',
  },
];

@Component({
  selector: 'app-admin-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AdminPeriodPicker],
  host: { class: 'block min-h-full bg-surface-sunken' },
  template: `
    <div class="mx-auto flex w-full max-w-[110rem] lg:px-4">
      <!-- Navigazione: colonna fissa su desktop -->
      <aside
        class="sticky top-16 hidden h-[calc(100dvh-4rem)] w-52 shrink-0 flex-col border-r border-subtle py-4 pr-4 lg:flex"
      >
        <p class="px-3 text-xs font-semibold tracking-wide text-muted uppercase">
          Amministrazione
        </p>
        <nav class="mt-3 flex-1" aria-label="Sezioni dell'amministrazione">
          <ul class="space-y-0.5">
            @for (item of nav; track item.path) {
              <li>
                <a
                  [routerLink]="['/admin', item.path]"
                  routerLinkActive="bg-brand-subtle text-brand"
                  class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-default transition-colors duration-150 hover:bg-surface hover:text-strong focus-ring motion-reduce:transition-none"
                >
                  <svg
                    class="size-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path [attr.d]="item.icon" />
                  </svg>
                  {{ item.label }}
                </a>
              </li>
            }
          </ul>
        </nav>

        <div class="mt-4 border-t border-subtle px-3 pt-3">
          <p class="truncate text-xs text-muted">{{ operator() }}</p>
          <a
            routerLink="/"
            class="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline focus-ring"
          >
            <svg
              class="size-3.5"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M10 3 5 8l5 5" />
            </svg>
            Torna alla vitrina
          </a>
        </div>
      </aside>

      <div class="min-w-0 flex-1">
        <!-- Testata: il periodo condiviso resta sempre a portata di mano -->
        <header
          class="sticky top-16 z-20 border-b border-subtle bg-surface-sunken/95 px-4 py-3 backdrop-blur lg:px-6"
        >
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div class="min-w-0">
              <h1 class="text-base font-semibold text-strong">Amministrazione</h1>
              <p class="text-xs text-muted">
                Periodo condiviso da tutte le schermate · estremo destro escluso · fuso
                Europe/Rome
              </p>
            </div>
            <app-admin-period-picker />
          </div>

          <!-- Navigazione: barra scorrevole su schermo piccolo -->
          <nav class="-mx-4 mt-3 px-4 lg:hidden" aria-label="Sezioni dell'amministrazione">
            <ul class="flex gap-1 overflow-x-auto no-scrollbar">
              @for (item of nav; track item.path) {
                <li>
                  <a
                    [routerLink]="['/admin', item.path]"
                    routerLinkActive="bg-brand text-on-brand"
                    class="inline-flex items-center rounded-lg border border-subtle bg-surface-raised px-3 py-1.5 text-xs font-medium whitespace-nowrap text-default focus-ring"
                  >
                    {{ item.label }}
                  </a>
                </li>
              }
              <li>
                <a
                  routerLink="/"
                  class="inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap text-brand focus-ring"
                >
                  Vitrina
                </a>
              </li>
            </ul>
          </nav>
        </header>

        <main class="px-4 py-4 lg:px-6 lg:py-5">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
})
export class AdminLayout {
  private readonly auth = inject(AuthStore);
  /** Istanziato qui: il periodo deve sopravvivere al cambio di pagina dentro l'area. */
  protected readonly store = inject(AdminStore);
  protected readonly nav = NAV;

  protected readonly operator = computed(() => {
    const user = this.auth.user();
    return user ? `${user.full_name} · ${user.email}` : 'Operatore';
  });
}
