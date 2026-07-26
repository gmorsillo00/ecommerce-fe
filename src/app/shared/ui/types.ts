/**
 * Tipi e helper condivisi dal design system.
 *
 * Regola: le classi Tailwind devono comparire per intero nel sorgente (il
 * compilatore fa scanning testuale), quindi le mappe qui sotto contengono
 * stringhe complete e non concatenazioni tipo `bg-${tone}`.
 */

/** Dimensioni standard dei controlli. `md` è alto 44px: target di tocco pieno. */
export type UiSize = 'sm' | 'md' | 'lg';

/** Toni semantici disponibili in tutto il sistema. */
export type UiTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

/** Concatena classi ignorando i valori vuoti. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter((p): p is string => typeof p === 'string' && p.length > 0).join(' ');
}

let idSequence = 0;

/**
 * Id stabile per collegare label, hint ed errori.
 * Il contatore riparte da zero sia sul server sia nel browser e i componenti
 * vengono creati nello stesso ordine, quindi l'idratazione combacia.
 */
export function uiId(prefix = 'ui'): string {
  idSequence += 1;
  return `${prefix}-${idSequence.toString(36)}`;
}

/** Formattatore di valuta condiviso (it-IT), memoizzato per codice valuta. */
const currencyFormatters = new Map<string, Intl.NumberFormat>();

export function uiCurrencyFormatter(currency: string): Intl.NumberFormat {
  const key = currency.toUpperCase();
  let formatter = currencyFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('it-IT', {
      style: 'currency',
      currency: key,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      // `useGrouping: 'auto'` (default) segue CLDR, che per l'italiano non separa
      // le migliaia sotto le 5 cifre: verrebbe «1299,00 €» accanto a
      // «12.480,00 €». In un listino prezzi la separazione va sempre messa, e
      // renderla esplicita elimina anche ogni differenza fra server e browser.
      useGrouping: true,
    });
    currencyFormatters.set(key, formatter);
  }
  return formatter;
}

/** Centesimi (intero) → stringa formattata. Il denaro resta intero fino alla vista. */
export function uiFormatCents(cents: number, currency = 'EUR'): string {
  return uiCurrencyFormatter(currency).format(cents / 100);
}

/** Percentuale con segno, formato italiano: `+12,4%`. */
export function uiFormatDelta(value: number, fractionDigits = 1): string {
  const formatted = new Intl.NumberFormat('it-IT', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    signDisplay: 'exceptZero',
  }).format(value);
  return `${formatted}%`;
}
