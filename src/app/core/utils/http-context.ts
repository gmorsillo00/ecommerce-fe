/**
 * Metadati per singola richiesta HTTP, passati via `HttpContext` (non finiscono in rete).
 *
 * Serve a spegnere il toast automatico dell'`errorInterceptor` per le chiamate “di sfondo”
 * (suggerimenti di ricerca, idratazione del carrello): un errore lì non deve interrompere
 * l'utente con un avviso.
 */
import { HttpContext, HttpContextToken } from '@angular/common/http';

/** `true` ⇒ nessun toast automatico per questa richiesta. L'errore viene comunque rilanciato. */
export const SILENT_HTTP_ERRORS = new HttpContextToken<boolean>(() => false);

/** Marca una richiesta come silenziosa: `this.http.get(url, { context: silentErrors() })`. */
export function silentErrors(context: HttpContext = new HttpContext()): HttpContext {
  return context.set(SILENT_HTTP_ERRORS, true);
}
