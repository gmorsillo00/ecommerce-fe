/** Tipi di utilità condivisi dalle feature. */

export type Nullable<T> = T | null;

/** Tutte le proprietà annullabili: comodo per i form parzialmente compilati. */
export type Nullish<T> = { [K in keyof T]: T[K] | null };

/** Chiavi di `T` il cui valore è assegnabile a `V`. */
export type KeysOfType<T, V> = {
  [K in keyof T]-?: T[K] extends V ? K : never;
}[keyof T];

/** Stato di un caricamento asincrono, quando basta un discriminante e non uno store. */
export type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

/** Query string tipizzata: valori scartati se `undefined`, `null` o stringa vuota. */
export type QueryParams = Record<string, string | number | boolean | undefined | null>;
