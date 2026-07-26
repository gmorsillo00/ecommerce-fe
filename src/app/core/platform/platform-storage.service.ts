/**
 * Accesso alla persistenza del browser, **SSR-safe**.
 *
 * Nessun componente e nessuno store toccano `localStorage` direttamente: sul server quel
 * simbolo non esiste e il rendering morirebbe. Qui, sul server, ogni lettura ritorna `null`
 * e ogni scrittura è un no-op — comportamento voluto: la sessione di un utente non deve
 * mai finire nella memoria del processo SSR condiviso.
 *
 * Anche nel browser tutto è dentro `try/catch`: in navigazione privata di Safari
 * `localStorage.setItem` solleva `QuotaExceededError`.
 */
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** Chiavi persistite. Il prefisso `alba.` evita collisioni con altre app sullo stesso host. */
export const STORAGE_KEYS = {
  /** Coerente con lo script inline di `index.html`: non rinominare senza aggiornarlo. */
  theme: 'alba.theme',
  cartToken: 'alba.cart_token',
  accessToken: 'alba.access_token',
  refreshToken: 'alba.refresh_token',
  user: 'alba.user',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

@Injectable({ providedIn: 'root' })
export class PlatformStorageService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /** `true` solo nel browser: permette alle chiamanti di saltare del tutto la persistenza. */
  get available(): boolean {
    return this.isBrowser && this.store !== null;
  }

  private get store(): Storage | null {
    if (!this.isBrowser) return null;
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  get(key: string): string | null {
    try {
      return this.store?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  set(key: string, value: string): void {
    try {
      this.store?.setItem(key, value);
    } catch {
      /* quota piena o storage negato: l'app funziona comunque, senza memoria */
    }
  }

  remove(key: string): void {
    try {
      this.store?.removeItem(key);
    } catch {
      /* idem */
    }
  }

  /** JSON tollerante: un valore corrotto viene rimosso invece di far esplodere l'app. */
  getJson<T>(key: string): T | null {
    const raw = this.get(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      this.remove(key);
      return null;
    }
  }

  setJson(key: string, value: unknown): void {
    try {
      this.set(key, JSON.stringify(value));
    } catch {
      /* strutture non serializzabili: non è un errore da mostrare all'utente */
    }
  }
}
