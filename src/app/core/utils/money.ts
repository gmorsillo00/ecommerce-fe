/**
 * Formattazione del denaro.
 *
 * Regola non negoziabile del progetto: gli importi viaggiano come **interi in centesimi**.
 * Qui si converte in stringa **solo per la vista**: nessun calcolo in virgola mobile risale
 * mai verso l'API.
 */

const DEFAULT_LOCALE = 'it-IT';

/** `Intl.NumberFormat` è costoso da istanziare: si riusa per coppia locale+valuta. */
const formatters = new Map<string, Intl.NumberFormat>();

function currencyFormatter(currency: string, locale: string): Intl.NumberFormat {
  const key = `${locale}|${currency}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/**
 * Centesimi → stringa localizzata (`12480` → `123,45 €`).
 * `null`/`undefined` diventano un trattino: mai `NaN €` in pagina.
 */
export function formatMoney(
  cents: number | null | undefined,
  currency = 'EUR',
  locale = DEFAULT_LOCALE,
): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  return currencyFormatter(currency, locale).format(cents / 100);
}

/** Variante senza simbolo di valuta, utile nelle tabelle con colonna valuta separata. */
export function formatAmount(
  cents: number | null | undefined,
  locale = DEFAULT_LOCALE,
): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/** Percentuale di sconto arrotondata, `null` se non c'è nulla da barrare. */
export function discountPercent(
  priceCents: number | null | undefined,
  compareAtCents: number | null | undefined,
): number | null {
  if (!priceCents || !compareAtCents) return null;
  if (compareAtCents <= priceCents) return null;
  return Math.round(((compareAtCents - priceCents) / compareAtCents) * 100);
}

/** Aliquota in basis point → etichetta (`2200` → `22%`). */
export function formatTaxRate(bp: number | null | undefined): string {
  if (bp === null || bp === undefined) return '—';
  const percent = bp / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2)}%`;
}

/** Variazione percentuale con segno esplicito (`12.4` → `+12,4%`). */
export function formatDeltaPercent(value: number | null | undefined, locale = DEFAULT_LOCALE): string {
  if (value === null || value === undefined) return '—';
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format(value);
  return `${formatted}%`;
}

/** Numero intero localizzato (`1284` → `1.284`). */
export function formatInteger(value: number | null | undefined, locale = DEFAULT_LOCALE): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
}
