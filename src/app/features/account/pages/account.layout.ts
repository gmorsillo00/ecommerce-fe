/**
 * Guscio dell'area cliente: intestazione con statistiche + navigazione laterale.
 *
 * Scelte da spiegare:
 *
 * - **La navigazione cambia forma, non contenuto.** Da `lg` in su è una colonna appiccicata
 *   (`lg:sticky`), sotto diventa una striscia orizzontale scorrevole (`overflow-x-auto` +
 *   `no-scrollbar`): su un telefono quattro voci in colonna spingerebbero il contenuto
 *   sotto la piega.
 * - **`/account/**` è `RenderMode.Client`** (vedi `app.routes.server.ts`): l'area privata non
 *   ha valore SEO e sul server non esiste sessione. Il profilo si carica quindi in
 *   `afterNextRender`, che sul server non viene eseguito: nessuna chiamata autenticata
 *   durante l'SSR, nessun 401 da gestire lì.
 * - Le statistiche arrivano da `GET /profile` (`orders_count`, `total_spent_cents`): sono già
 *   calcolate dal backend, il client non somma niente a mano.
 */
import { ChangeDetectionStrategy, Component, afterNextRender, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthStore } from '../../../core/state/auth.store';
import { formatDate, formatMoney, pluralize } from '../../../core/utils';
import { UiAvatar, UiButton, UiSkeleton, UiStatCard } from '../../../shared/ui';
import { AccountStore } from '../components/account.store';

interface AccountNavItem {
  readonly path: string;
  readonly label: string;
  readonly hint: string;
  readonly icon: 'user' | 'orders' | 'pin';
}

const NAV_ITEMS: readonly AccountNavItem[] = [
  { path: '/account/profilo', label: 'Profilo', hint: 'Dati e password', icon: 'user' },
  { path: '/account/ordini', label: 'Ordini', hint: 'Storico e stato', icon: 'orders' },
  { path: '/account/indirizzi', label: 'Indirizzi', hint: 'Rubrica di consegna', icon: 'pin' },
];

@Component({
  selector: 'app-account-layout',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    UiAvatar,
    UiButton,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="container-page py-8 lg:py-10">
      <!-- Intestazione -->
      <header class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex min-w-0 items-center gap-4">
          <ui-avatar [name]="displayName()" size="lg" />
          <div class="min-w-0">
            <p class="text-xs font-semibold tracking-widest text-muted uppercase">Area clienti</p>
            <h1 class="mt-0.5 truncate text-2xl tracking-tight sm:text-3xl">
              @if (greetingName()) {
                Ciao, {{ greetingName() }}
              } @else {
                Il tuo account
              }
            </h1>
            @if (email()) {
              <p class="truncate text-sm text-muted">{{ email() }}</p>
            }
          </div>
        </div>

        <div class="shrink-0">
          <ui-button variant="secondary" [link]="['/catalogo']">Continua lo shopping</ui-button>
        </div>
      </header>

      <!-- Statistiche: skeleton fino alla risposta, niente se il profilo non arriva -->
      @if (hasProfile()) {
        <div class="mt-6 grid gap-3 sm:grid-cols-3">
          <ui-stat-card label="Ordini" [value]="ordersLabel()" />
          <ui-stat-card label="Totale speso" [value]="totalSpent()" />
          <ui-stat-card label="Cliente dal" [value]="memberSince()" />
        </div>
      } @else if (!failed()) {
        <div class="mt-6 grid gap-3 sm:grid-cols-3">
          <ui-skeleton variant="rect" height="6.5rem" />
          <ui-skeleton variant="rect" height="6.5rem" />
          <ui-skeleton variant="rect" height="6.5rem" />
        </div>
      }

      <!-- Navigazione + contenuto -->
      <div class="mt-8 grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Sezioni dell'area cliente">
          <ul
            class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0 lg:pb-0"
          >
            @for (item of navItems; track item.path) {
              <li class="shrink-0 lg:shrink">
                <a
                  [routerLink]="item.path"
                  routerLinkActive="border-brand/30 bg-brand-subtle text-brand"
                  #active="routerLinkActive"
                  class="flex items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-sm font-medium text-default transition-colors duration-150 ease-out hover:bg-surface-sunken hover:text-strong focus-ring motion-reduce:transition-none"
                  [attr.aria-current]="active.isActive ? 'page' : null"
                >
                  <span class="shrink-0" aria-hidden="true">
                    @switch (item.icon) {
                      @case ('user') {
                        <svg
                          class="size-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.6"
                          stroke-linecap="round"
                        >
                          <circle cx="12" cy="8" r="3.5" />
                          <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
                        </svg>
                      }
                      @case ('orders') {
                        <svg
                          class="size-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.6"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        >
                          <path d="M4 7.5 12 3.5l8 4v9l-8 4-8-4v-9Z" />
                          <path d="M4 7.5 12 11.5l8-4M12 11.5V20" />
                        </svg>
                      }
                      @case ('pin') {
                        <svg
                          class="size-5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.6"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        >
                          <path d="M12 21s6.5-5.4 6.5-10a6.5 6.5 0 0 0-13 0C5.5 15.6 12 21 12 21Z" />
                          <circle cx="12" cy="10.5" r="2.4" />
                        </svg>
                      }
                    }
                  </span>
                  <span class="flex min-w-0 flex-col">
                    <span>{{ item.label }}</span>
                    <span class="hidden text-xs font-normal text-muted lg:block">
                      {{ item.hint }}
                    </span>
                  </span>
                </a>
              </li>
            }

            <li class="shrink-0 lg:mt-3 lg:border-t lg:border-subtle lg:pt-3">
              <button
                type="button"
                class="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-sm font-medium text-default transition-colors duration-150 ease-out hover:bg-danger-subtle hover:text-danger focus-ring motion-reduce:transition-none"
                (click)="logout()"
              >
                <span class="shrink-0" aria-hidden="true">
                  <svg
                    class="size-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M15 4.5h3A1.5 1.5 0 0 1 19.5 6v12A1.5 1.5 0 0 1 18 19.5h-3" />
                    <path d="M10 8.5 6.5 12l3.5 3.5M6.5 12H15" />
                  </svg>
                </span>
                Esci
              </button>
            </li>
          </ul>
        </nav>

        <div class="min-w-0">
          <router-outlet />
        </div>
      </div>
    </div>
  `,
})
export class AccountLayout {
  private readonly account = inject(AccountStore);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  protected readonly navItems = NAV_ITEMS;

  protected readonly hasProfile = computed(() => this.account.profile() !== null);
  /** Il profilo non è arrivato: le statistiche si nascondono invece di restare in skeleton. */
  protected readonly failed = computed(() => this.account.error() !== null);

  /** Nome dal profilo se è arrivato, altrimenti quello già in sessione: zero attese vuote. */
  protected readonly displayName = computed(
    () => this.account.fullName() || this.auth.displayName(),
  );
  protected readonly greetingName = computed(
    () => this.account.firstName() || this.displayName().split(/\s+/)[0] || '',
  );
  protected readonly email = computed(() => this.account.email() || (this.auth.user()?.email ?? ''));

  protected readonly ordersLabel = computed(() => {
    const count = this.account.ordersCount();
    return `${count} ${pluralize(count, 'ordine', 'ordini')}`;
  });

  protected readonly totalSpent = computed(() => formatMoney(this.account.totalSpentCents()));

  protected readonly memberSince = computed(() => formatDate(this.account.memberSince()));

  constructor() {
    afterNextRender(() => this.account.load());
  }

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/');
  }
}
