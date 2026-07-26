/**
 * Normalizzazione degli errori HTTP.
 *
 * Il backend parla una lingua sola: `{ "error": { "code", "message", "details" } }`.
 * Qui si trasforma qualunque cosa arrivi (errore di rete, HTML di un proxy, 500 senza
 * corpo) in quella stessa forma, così le feature scrivono `if (err.code === 'OUT_OF_STOCK')`
 * e non tre `if` annidati su `error.error.error`.
 */
import { HttpErrorResponse } from '@angular/common/http';

import type { ApiError, ApiErrorCode, ValidationDetails } from '../api/models';

/** Errore già normalizzato: quello che le feature consumano. */
export interface ApiErrorInfo {
  code: ApiErrorCode | (string & {});
  message: string;
  /** Status HTTP; `0` per un errore di rete o per una richiesta annullata. */
  status: number;
  details?: unknown;
}

/** Messaggi di riserva quando il backend non ne fornisce uno leggibile. */
export const ERROR_MESSAGES_IT: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: 'Alcuni dati non sono validi: controlla i campi evidenziati.',
  UNAUTHENTICATED: 'Sessione scaduta: accedi di nuovo per continuare.',
  FORBIDDEN: 'Non hai i permessi necessari per questa operazione.',
  NOT_FOUND: 'Non abbiamo trovato quello che cercavi.',
  CONFLICT: 'Operazione non possibile nello stato attuale.',
  ILLEGAL_TRANSITION: 'Questo cambio di stato non è permesso.',
  OUT_OF_STOCK: 'Disponibilità insufficiente per il prodotto richiesto.',
  CART_EMPTY: 'Il carrello è vuoto.',
  COUPON_INVALID: 'Il codice sconto non è valido o non è applicabile.',
  PAYMENT_FAILED: 'Il pagamento è stato rifiutato.',
  EMAIL_ALREADY_USED: 'Questa email è già registrata.',
  INVALID_CREDENTIALS: 'Email o password non corretti.',
  RATE_LIMITED: 'Troppe richieste: riprova tra qualche istante.',
  TRACKING_REQUIRED: 'Per segnare l’ordine come spedito serve il numero di tracking.',
  INTERNAL_ERROR: 'Si è verificato un errore inatteso. Riprova tra poco.',
};

const NETWORK_ERROR: ApiErrorInfo = {
  code: 'NETWORK_ERROR',
  message: 'Connessione non disponibile: controlla la rete e riprova.',
  status: 0,
};

function isApiErrorBody(value: unknown): value is ApiError {
  if (typeof value !== 'object' || value === null) return false;
  const inner = (value as { error?: unknown }).error;
  if (typeof inner !== 'object' || inner === null) return false;
  return typeof (inner as { code?: unknown }).code === 'string';
}

/** Qualunque errore → `ApiErrorInfo`. Non solleva mai. */
export function toApiError(error: unknown): ApiErrorInfo {
  if (!(error instanceof HttpErrorResponse)) {
    if (isApiErrorBody(error)) {
      return { code: error.error.code, message: error.error.message, status: 0, details: error.error.details };
    }
    const message = error instanceof Error ? error.message : String(error ?? '');
    return { ...NETWORK_ERROR, message: message || NETWORK_ERROR.message };
  }

  // Status 0 = richiesta mai arrivata a destinazione (offline, DNS, CORS, annullata).
  if (error.status === 0) return NETWORK_ERROR;

  const body: unknown = error.error;
  if (isApiErrorBody(body)) {
    const { code, message, details } = body.error;
    return {
      code,
      message: message || fallbackMessage(code),
      status: error.status,
      details,
    };
  }

  const code = codeFromStatus(error.status);
  return { code, message: fallbackMessage(code), status: error.status };
}

function fallbackMessage(code: string): string {
  return (
    (ERROR_MESSAGES_IT as Record<string, string | undefined>)[code] ??
    ERROR_MESSAGES_IT.INTERNAL_ERROR
  );
}

function codeFromStatus(status: number): ApiErrorCode {
  switch (status) {
    case 401:
      return 'UNAUTHENTICATED';
    case 402:
      return 'PAYMENT_FAILED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 422:
      return 'VALIDATION_ERROR';
    case 429:
      return 'RATE_LIMITED';
    default:
      return 'INTERNAL_ERROR';
  }
}

/** Confronto comodo: `hasErrorCode(err, 'OUT_OF_STOCK')`. */
export function hasErrorCode(error: unknown, code: ApiErrorCode | (string & {})): boolean {
  return toApiError(error).code === code;
}

/**
 * Errori di validazione appiattiti a `{ campo: 'primo messaggio' }`, pronti da mostrare
 * accanto ai controlli del form.
 */
export function fieldErrors(error: unknown): Record<string, string> {
  const info = toApiError(error);
  const details = info.details as ValidationDetails | undefined;
  const fields = details?.fields;
  if (!fields) return {};
  const out: Record<string, string> = {};
  for (const [field, messages] of Object.entries(fields)) {
    const first = Array.isArray(messages) ? messages[0] : messages;
    if (typeof first === 'string' && first) out[field] = first;
  }
  return out;
}
