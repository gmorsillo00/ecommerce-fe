/**
 * Notifiche transitorie.
 *
 * I timer di auto-chiusura vengono creati **solo nel browser**: sul server un `setTimeout`
 * pendente ritarda (o blocca) la stabilizzazione dell'SSR. Sul server i toast restano
 * comunque in lista — non servono a nessuno, ma non fanno danni ed evitano `if` sparsi.
 */
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  tone?: ToastTone;
  title: string;
  message?: string;
  /** Millisecondi prima della chiusura automatica; `0` la disattiva. */
  durationMs?: number;
}

export interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  message?: string;
  durationMs: number;
}

/** Gli errori restano più a lungo: chi ha appena perso un'operazione deve poter leggere. */
const DEFAULT_DURATION: Record<ToastTone, number> = {
  success: 4000,
  info: 5000,
  warning: 7000,
  error: 9000,
};

/** Oltre questo numero i più vecchi escono: una colonna di dieci toast è illeggibile. */
const MAX_VISIBLE = 4;

@Injectable({ providedIn: 'root' })
export class ToastStore {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _toasts = signal<readonly Toast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 1;

  readonly toasts = this._toasts.asReadonly();
  readonly hasToasts = computed(() => this._toasts().length > 0);

  /** Aggiunge un toast e ne restituisce l'id (per chiuderlo a mano). */
  push(input: ToastInput): number {
    const tone = input.tone ?? 'info';
    const toast: Toast = {
      id: this.nextId++,
      tone,
      title: input.title,
      message: input.message,
      durationMs: input.durationMs ?? DEFAULT_DURATION[tone],
    };

    this._toasts.update((list) => {
      const next = [...list, toast];
      return next.length > MAX_VISIBLE ? next.slice(next.length - MAX_VISIBLE) : next;
    });

    if (this.isBrowser && toast.durationMs > 0) {
      this.timers.set(
        toast.id,
        setTimeout(() => this.dismiss(toast.id), toast.durationMs),
      );
    }
    return toast.id;
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this._toasts.update((list) => list.filter((toast) => toast.id !== id));
  }

  clear(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this._toasts.set([]);
  }

  // Scorciatoie: rendono il codice chiamante leggibile a colpo d'occhio.

  success(title: string, message?: string): number {
    return this.push({ tone: 'success', title, message });
  }

  error(title: string, message?: string): number {
    return this.push({ tone: 'error', title, message });
  }

  warning(title: string, message?: string): number {
    return this.push({ tone: 'warning', title, message });
  }

  info(title: string, message?: string): number {
    return this.push({ tone: 'info', title, message });
  }
}
