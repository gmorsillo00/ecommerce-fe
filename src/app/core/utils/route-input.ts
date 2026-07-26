/**
 * Normalizzatore per gli `input()` legati a parametri di rotta o di query string.
 *
 * ⚠️ Trappola che questo helper esiste per chiudere: con `withComponentInputBinding()` il
 * router assegna **`undefined`** quando il parametro è assente, sovrascrivendo il valore di
 * default dichiarato. Quindi `input('', { alias: 'q' })` **non** garantisce una stringa: al
 * primo rendering senza `?q=` vale `undefined`, e un `.trim()` a valle diventa un
 * `TypeError` dentro un `computed` che azzera il rendering del componente — nel nostro caso
 * la tabella degli ordini in amministrazione restava vuota, con l'errore solo in console.
 *
 * Uso (il compilatore Angular pretende che `input()` stia nell'inizializzatore del campo,
 * quindi non si può incapsulare oltre):
 *
 * ```ts
 * readonly qParam = input('', { alias: 'q', transform: routeParam });
 * ```
 */
export function routeParam(value: string | undefined | null): string {
  return value ?? '';
}

/** Variante per i parametri numerici (pagina, quantità): `?page=` assente ⇒ 1. */
export function routeParamNumber(fallback = 1) {
  return (value: string | number | undefined | null): number => {
    if (value === undefined || value === null || value === '') return fallback;
    const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };
}
