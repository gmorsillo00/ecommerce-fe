/**
 * Debounce, nelle due forme che servono davvero in Angular moderno.
 *
 * - `debounce()` per i callback imperativi (resize, scroll).
 * - `debouncedSignal()` per derivare un signal “calmo” da uno che cambia a ogni tasto,
 *   senza scrivere una pipeline RxJS in ogni componente.
 */
import { Injector, PLATFORM_ID, Signal, effect, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** Ritarda l'esecuzione fino a `ms` di silenzio. `cancel()` annulla l'attesa in corso. */
export function debounce<A extends unknown[]>(
  fn: (...args: A) => void,
  ms = 250,
): ((...args: A) => void) & { cancel: () => void } {
  let handle: ReturnType<typeof setTimeout> | undefined;
  const wrapped = (...args: A): void => {
    if (handle !== undefined) clearTimeout(handle);
    handle = setTimeout(() => {
      handle = undefined;
      fn(...args);
    }, ms);
  };
  wrapped.cancel = (): void => {
    if (handle !== undefined) clearTimeout(handle);
    handle = undefined;
  };
  return wrapped;
}

/**
 * Copia “ritardata” di un signal: utile per non chiamare l'API a ogni battuta.
 * Va creata in un contesto di injection (campo di classe) oppure passando `injector`.
 *
 * Implementata con `signal` + `effect` invece che con `toObservable().pipe(debounceTime())`:
 * la versione RxJS restituiva `undefined` prima della prima emissione, e i chiamanti che
 * facevano `debouncedSignal(...)().trim()` dentro un `computed` morivano al primo rendering
 * (tabelle admin vuote, con un TypeError silenzioso in console). Qui il valore iniziale è
 * sempre quello della sorgente, quindi non esiste una finestra in cui sia indefinito.
 */
export function debouncedSignal<T>(
  source: Signal<T>,
  ms = 250,
  options?: { injector?: Injector },
): Signal<T> {
  const debounced = signal(source());
  // Sul server non c'è digitazione da attendere: ritardare bloccherebbe solo la
  // stabilizzazione dell'SSR.
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID, { optional: true }) ?? 'server');

  effect(
    (onCleanup) => {
      const value = source();
      if (!isBrowser) {
        debounced.set(value);
        return;
      }
      const handle = setTimeout(() => debounced.set(value), ms);
      onCleanup(() => clearTimeout(handle));
    },
    { injector: options?.injector },
  );

  return debounced.asReadonly();
}
