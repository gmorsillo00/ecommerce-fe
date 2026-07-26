/**
 * Testata del sito: logo, navigazione per categoria, ricerca, carrello, account, tema.
 *
 * Note che contano:
 * - le categorie arrivano dall'API **durante l'SSR** (via `toSignal` su `HttpClient`), quindi
 *   l'HTML servito contiene i link reali: navigabile e indicizzabile senza JavaScript;
 * - un errore sulle categorie non deve far cadere la pagina: si degrada a lista vuota
 *   (`catchError`), altrimenti `toSignal` rilancerebbe l'errore in fase di rendering;
 * - il badge del carrello legge `CartStore.itemCount()`, che vale 0 finché un carrello non
 *   esiste: nessuna richiesta di creazione parte dalla testata;
 * - su mobile, menu a panino con pannello a scomparsa; su desktop, barra con sottomenu.
 */
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import { CatalogApi } from '../api/catalog.service';
import { StoreApi } from '../api/store.service';
import type { Category } from '../api/models';
import { AuthStore } from '../state/auth.store';
import { CartStore } from '../state/cart.store';
import { SearchBox } from './search-box';
import { ThemeToggle } from './theme-toggle';
import { formatMoney } from '../utils/money';

interface NavCategory {
  slug: string;
  name: string;
  children: Array<{ slug: string; name: string; product_count: number }>;
}

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, SearchBox, ThemeToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'sticky top-0 z-30 block border-b border-subtle bg-surface/95 backdrop-blur',
    // I menu si chiudono al click fuori e con Esc: due gesti che ogni utente si aspetta.
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeMenus()',
  },
  template: `
    <!-- Nastro promozionale: la soglia arriva dalle impostazioni del negozio -->
    @if (freeShippingThreshold(); as threshold) {
      <p class="bg-brand px-4 py-1.5 text-center text-xs text-on-brand">
        Spedizione gratuita da {{ money(threshold) }} · resi entro 30 giorni
      </p>
    }

    <div class="container-page flex h-16 items-center gap-3">
      <!-- Panino: solo mobile -->
      <button
        type="button"
        class="inline-flex size-10 items-center justify-center rounded-full text-muted transition hover:bg-surface-sunken hover:text-strong focus-ring lg:hidden"
        [attr.aria-expanded]="mobileOpen()"
        aria-controls="mobile-nav"
        aria-label="Apri il menu di navigazione"
        (click)="mobileOpen.set(!mobileOpen())"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="size-5" aria-hidden="true">
          <path stroke-linecap="round" d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      <a
        routerLink="/"
        class="flex shrink-0 items-center gap-2 rounded-md focus-ring"
        [attr.aria-label]="storeName() + ' — vai alla home'"
      >
        <span class="inline-flex size-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-on-brand" aria-hidden="true">A</span>
        <span class="text-lg font-semibold tracking-tight text-strong">{{ storeName() }}</span>
      </a>

      <!-- Navigazione desktop -->
      <nav class="hidden min-w-0 flex-1 lg:block" aria-label="Categorie">
        <ul class="flex items-center gap-1">
          <li>
            <a
              routerLink="/catalogo"
              routerLinkActive="text-brand"
              [routerLinkActiveOptions]="{ exact: true }"
              class="rounded-full px-3 py-2 text-sm text-default transition hover:bg-surface-sunken focus-ring"
            >
              Tutto
            </a>
          </li>
          @for (category of topCategories(); track category.slug) {
            <li class="group relative">
              <a
                [routerLink]="['/catalogo', category.slug]"
                routerLinkActive="text-brand"
                class="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm text-default transition hover:bg-surface-sunken focus-ring"
              >
                {{ category.name }}
                @if (category.children.length) {
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6" />
                  </svg>
                }
              </a>

              @if (category.children.length) {
                <!-- Sottomenu su hover e su focus da tastiera (focus-within) -->
                <ul
                  class="invisible absolute top-full left-0 z-40 min-w-56 origin-top -translate-y-1 rounded-xl border border-subtle bg-surface-raised p-1.5 opacity-0 shadow-xl transition group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100"
                >
                  @for (child of category.children; track child.slug) {
                    <li>
                      <a
                        [routerLink]="['/catalogo', child.slug]"
                        class="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm text-default transition hover:bg-surface-sunken focus-ring"
                      >
                        <span>{{ child.name }}</span>
                        <span class="text-xs text-muted">{{ child.product_count }}</span>
                      </a>
                    </li>
                  }
                </ul>
              }
            </li>
          }
        </ul>
      </nav>

      <div class="ml-auto hidden w-full max-w-sm md:block">
        <app-search-box />
      </div>

      <div class="ml-auto flex items-center gap-1 md:ml-0">
        <app-theme-toggle />

        <!-- Menu utente -->
        <div class="relative">
          <button
            type="button"
            class="inline-flex size-10 items-center justify-center rounded-full border border-subtle text-muted transition hover:bg-surface-sunken hover:text-strong focus-ring"
            [attr.aria-expanded]="userMenuOpen()"
            aria-haspopup="menu"
            aria-controls="user-menu"
            [attr.aria-label]="auth.isAuthenticated() ? 'Menu account di ' + auth.displayName() : 'Accedi o registrati'"
            (click)="userMenuOpen.set(!userMenuOpen())"
          >
            @if (auth.isAuthenticated()) {
              <span class="text-xs font-semibold text-default">{{ auth.initials() }}</span>
            } @else {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="size-5" aria-hidden="true">
                <circle cx="12" cy="8" r="3.5" />
                <path stroke-linecap="round" d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </svg>
            }
          </button>

          @if (userMenuOpen()) {
            <div
              id="user-menu"
              role="menu"
              class="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-subtle bg-surface-raised p-1.5 shadow-xl"
            >
              @if (auth.isAuthenticated()) {
                <p class="truncate px-3 py-2 text-xs text-muted">{{ auth.user()?.email }}</p>
                <a role="menuitem" routerLink="/account/profilo" class="block rounded-lg px-3 py-2 text-sm text-default transition hover:bg-surface-sunken focus-ring" (click)="closeMenus()">
                  Il mio profilo
                </a>
                <a role="menuitem" routerLink="/account/ordini" class="block rounded-lg px-3 py-2 text-sm text-default transition hover:bg-surface-sunken focus-ring" (click)="closeMenus()">
                  I miei ordini
                </a>
                <a role="menuitem" routerLink="/account/indirizzi" class="block rounded-lg px-3 py-2 text-sm text-default transition hover:bg-surface-sunken focus-ring" (click)="closeMenus()">
                  I miei indirizzi
                </a>
                @if (auth.isAdmin()) {
                  <a role="menuitem" routerLink="/admin" class="mt-1 block rounded-lg border-t border-subtle px-3 py-2 text-sm text-brand transition hover:bg-surface-sunken focus-ring" (click)="closeMenus()">
                    Amministrazione
                  </a>
                }
                <button
                  type="button"
                  role="menuitem"
                  class="mt-1 block w-full rounded-lg px-3 py-2 text-left text-sm text-default transition hover:bg-surface-sunken focus-ring"
                  (click)="logout()"
                >
                  Esci
                </button>
              } @else {
                <a role="menuitem" routerLink="/accedi" class="block rounded-lg px-3 py-2 text-sm text-default transition hover:bg-surface-sunken focus-ring" (click)="closeMenus()">
                  Accedi
                </a>
                <a role="menuitem" routerLink="/registrati" class="block rounded-lg px-3 py-2 text-sm text-default transition hover:bg-surface-sunken focus-ring" (click)="closeMenus()">
                  Crea un account
                </a>
              }
            </div>
          }
        </div>

        <!-- Carrello -->
        <button
          type="button"
          class="relative inline-flex size-10 items-center justify-center rounded-full border border-subtle text-muted transition hover:bg-surface-sunken hover:text-strong focus-ring"
          [attr.aria-label]="cartLabel()"
          (click)="openCart()"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="size-5" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 4h2l2.4 11.2A2 2 0 0 0 9.36 17h7.9a2 2 0 0 0 1.96-1.6L21 8H6" />
            <circle cx="10" cy="20" r="1.3" />
            <circle cx="18" cy="20" r="1.3" />
          </svg>
          @if (cart.itemCount() > 0) {
            <span
              class="absolute -top-1 -right-1 inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs leading-5 font-semibold text-on-brand"
              aria-hidden="true"
            >
              {{ cart.itemCount() > 99 ? '99+' : cart.itemCount() }}
            </span>
          }
        </button>
      </div>
    </div>

    <!-- Ricerca su mobile: sempre visibile, è il punto d'ingresso principale -->
    <div class="border-t border-subtle px-4 pb-3 md:hidden">
      <app-search-box />
    </div>

    <!-- Pannello di navigazione mobile -->
    @if (mobileOpen()) {
      <nav id="mobile-nav" class="border-t border-subtle px-4 py-3 lg:hidden" aria-label="Categorie">
        <ul class="space-y-1">
          <li>
            <a
              routerLink="/catalogo"
              class="block rounded-lg px-3 py-2 text-sm font-medium text-default transition hover:bg-surface-sunken focus-ring"
              (click)="closeMenus()"
            >
              Tutto il catalogo
            </a>
          </li>
          @for (category of topCategories(); track category.slug) {
            <li>
              <a
                [routerLink]="['/catalogo', category.slug]"
                class="block rounded-lg px-3 py-2 text-sm font-medium text-default transition hover:bg-surface-sunken focus-ring"
                (click)="closeMenus()"
              >
                {{ category.name }}
              </a>
              @if (category.children.length) {
                <ul class="mt-1 ml-3 space-y-0.5 border-l border-subtle pl-3">
                  @for (child of category.children; track child.slug) {
                    <li>
                      <a
                        [routerLink]="['/catalogo', child.slug]"
                        class="block rounded-lg px-3 py-1.5 text-sm text-muted transition hover:bg-surface-sunken hover:text-strong focus-ring"
                        (click)="closeMenus()"
                      >
                        {{ child.name }}
                      </a>
                    </li>
                  }
                </ul>
              }
            </li>
          }
        </ul>
      </nav>
    }
  `,
})
export class Header {
  protected readonly auth = inject(AuthStore);
  protected readonly cart = inject(CartStore);
  private readonly catalog = inject(CatalogApi);
  private readonly storeApi = inject(StoreApi);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly mobileOpen = signal(false);
  protected readonly userMenuOpen = signal(false);

  protected readonly money = formatMoney;

  /**
   * Impostazioni del negozio. `catchError` obbligatorio: senza, un backend spento farebbe
   * fallire il rendering SSR dell'intera pagina invece di nascondere un nastro promozionale.
   */
  private readonly settings = toSignal(
    this.storeApi.settings().pipe(catchError(() => of(null))),
    { initialValue: null },
  );

  protected readonly storeName = computed(() => this.settings()?.store_name ?? 'Aurelia');
  protected readonly freeShippingThreshold = computed(
    () => this.settings()?.free_shipping_threshold_cents ?? null,
  );

  private readonly categories = toSignal(
    this.catalog.categories().pipe(catchError(() => of<Category[]>([]))),
    { initialValue: [] as Category[] },
  );

  /** Albero a due livelli, ordinato per `position`. Solo le prime sei radici in barra. */
  protected readonly topCategories = computed<NavCategory[]>(() => {
    const all = this.categories();
    const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

    const roots = all.filter((category) => category.parent_id === null).sort(byPosition);
    return roots.slice(0, 6).map((root) => ({
      slug: root.slug,
      name: root.name,
      children: all
        .filter((category) => category.parent_id === root.id)
        .sort(byPosition)
        .map((child) => ({ slug: child.slug, name: child.name, product_count: child.product_count })),
    }));
  });

  protected readonly cartLabel = computed(() => {
    const count = this.cart.itemCount();
    if (count === 0) return 'Carrello vuoto: apri il pannello';
    return `Carrello: ${count} ${count === 1 ? 'articolo' : 'articoli'}. Apri il pannello`;
  });

  protected openCart(): void {
    this.closeMenus();
    this.cart.openDrawer();
  }

  protected closeMenus(): void {
    this.mobileOpen.set(false);
    this.userMenuOpen.set(false);
  }

  protected onDocumentClick(event: Event): void {
    if (this.host.nativeElement.contains(event.target as Node)) return;
    this.closeMenus();
  }

  protected logout(): void {
    this.closeMenus();
    this.auth.logout();
    void this.router.navigateByUrl('/');
  }
}
