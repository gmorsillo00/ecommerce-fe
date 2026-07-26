/**
 * Formattazione delle date.
 *
 * L'API manda sempre ISO-8601 UTC con `Z` (vedi API_CONTRACT). Qui si passa all'ora locale
 * e alla lingua italiana. Nessuna libreria: `Intl` basta e non pesa sul bundle.
 */

const DEFAULT_LOCALE = 'it-IT';

const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let found = dateTimeFormatters.get(key);
  if (!found) {
    found = new Intl.DateTimeFormat(locale, options);
    dateTimeFormatters.set(key, found);
  }
  return found;
}

/** Parsing tollerante: `null` invece di `Invalid Date`, così i template non stampano NaN. */
export function parseIso(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** `25 luglio 2026` */
export function formatDate(value: string | Date | null | undefined, locale = DEFAULT_LOCALE): string {
  const date = parseIso(value);
  if (!date) return '—';
  return formatter(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

/** `25/07/2026` */
export function formatDateShort(value: string | Date | null | undefined, locale = DEFAULT_LOCALE): string {
  const date = parseIso(value);
  if (!date) return '—';
  return formatter(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

/** `25/07/2026, 11:12` */
export function formatDateTime(value: string | Date | null | undefined, locale = DEFAULT_LOCALE): string {
  const date = parseIso(value);
  if (!date) return '—';
  return formatter(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** `oggi alle 11:12` / `ieri alle 09:04` / data breve per il resto. */
export function formatDateHuman(
  value: string | Date | null | undefined,
  locale = DEFAULT_LOCALE,
  now: Date = new Date(),
): string {
  const date = parseIso(value);
  if (!date) return '—';
  const time = formatter(locale, { hour: '2-digit', minute: '2-digit' }).format(date);
  const days = calendarDaysBetween(date, now);
  if (days === 0) return `oggi alle ${time}`;
  if (days === 1) return `ieri alle ${time}`;
  if (days < 7) return `${days} giorni fa`;
  return formatDate(date, locale);
}

function calendarDaysBetween(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

/** `Date` → `2026-07-25`, il formato che l'API vuole per i filtri `from`/`to`. */
export function toIsoDate(value: Date): string {
  const year = value.getFullYear();
  const month = `${value.getMonth() + 1}`.padStart(2, '0');
  const day = `${value.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Intervallo pronto per i filtri admin: ultimi `days` giorni, estremo destro escluso. */
export function lastDaysRange(days: number, now: Date = new Date()): { from: string; to: string } {
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
  return { from: toIsoDate(from), to: toIsoDate(to) };
}
