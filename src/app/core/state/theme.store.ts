/**
 * Tema chiaro/scuro/di sistema.
 *
 * Contratto con lo script inline di `index.html` (che gira **prima** del primo paint per
 * evitare il lampo di bianco):
 * - chiave `alba.theme`;
 * - valore `'light'` o `'dark'` per una scelta esplicita dell'utente;
 * - **chiave assente** = “segui il sistema”. Per questo `system` fa `remove` e non
 *   `setItem('system')`: lo script inline interpreta qualunque valore diverso da `'dark'`
 *   come chiaro, e scriverlo romperebbe il dark mode di sistema al primo paint.
 *
 * La classe `dark` sul `documentElement` è ciò che Tailwind osserva
 * (`@custom-variant dark (&:where(.dark, .dark *))`).
 */
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { PlatformStorageService, STORAGE_KEYS } from '../platform/platform-storage.service';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

/** Ordine del ciclo del pulsante: chiaro → scuro → sistema → chiaro. */
const CYCLE: readonly ThemeMode[] = ['light', 'dark', 'system'];

export const THEME_LABELS: Record<ThemeMode, string> = {
  light: 'Chiaro',
  dark: 'Scuro',
  system: 'Sistema',
};

@Injectable({ providedIn: 'root' })
export class ThemeStore {
  private readonly storage = inject(PlatformStorageService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _mode = signal<ThemeMode>('system');
  private readonly _systemDark = signal(false);

  readonly mode = this._mode.asReadonly();

  /** Tema effettivamente applicato, risolvendo `system`. */
  readonly resolved = computed<ResolvedTheme>(() => {
    const mode = this._mode();
    if (mode === 'system') return this._systemDark() ? 'dark' : 'light';
    return mode;
  });

  readonly isDark = computed(() => this.resolved() === 'dark');
  readonly label = computed(() => THEME_LABELS[this._mode()]);

  constructor() {
    // Sul server non c'è né storage né `matchMedia` né documento da modificare: il markup
    // parte in tema chiaro e lo script inline sistema tutto prima che l'utente veda qualcosa.
    if (!this.isBrowser) return;

    const saved = this.storage.get(STORAGE_KEYS.theme);
    if (saved === 'light' || saved === 'dark') this._mode.set(saved);

    const query = window.matchMedia('(prefers-color-scheme: dark)');
    this._systemDark.set(query.matches);
    query.addEventListener('change', (event) => this._systemDark.set(event.matches));

    // Unico side effect legittimo: sincronizzare il DOM con lo stato derivato.
    effect(() => this.apply(this.resolved()));
  }

  set(mode: ThemeMode): void {
    this._mode.set(mode);
    if (!this.isBrowser) return;
    if (mode === 'system') this.storage.remove(STORAGE_KEYS.theme);
    else this.storage.set(STORAGE_KEYS.theme, mode);
  }

  /** Passa al tema successivo del ciclo. */
  cycle(): void {
    const index = CYCLE.indexOf(this._mode());
    this.set(CYCLE[(index + 1) % CYCLE.length]);
  }

  /** Scorciatoia per un interruttore a due stati: fissa una scelta esplicita. */
  toggle(): void {
    this.set(this.isDark() ? 'light' : 'dark');
  }

  private apply(theme: ResolvedTheme): void {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.dataset['theme'] = theme;
    root.style.colorScheme = theme;
  }
}
