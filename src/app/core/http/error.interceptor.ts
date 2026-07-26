/**
 * Rete di sicurezza per gli errori HTTP.
 *
 * Fa due cose, e nessuna di più:
 *
 * 1. **Normalizza**: qualunque fallimento (corpo `{error:{code,message}}`, 500 muto, HTML di
 *    un proxy, rete assente) diventa un `ApiErrorInfo` leggibile — vedi `core/utils/api-error.ts`.
 * 2. **Avvisa solo quando nessun altro lo farà**: mostra un toast per gli errori *non*
 *    gestiti. Gli errori di dominio previsti dal contratto passano indenni, perché è la
 *    feature (o `CartStore`) a doverli spiegare nel posto giusto: `OUT_OF_STOCK` accanto
 *    alla riga del carrello, `COUPON_INVALID` sotto il campo del codice, `VALIDATION_ERROR`
 *    sui singoli campi del form. Un toast generico in quei casi è rumore che copre
 *    l'informazione utile.
 *
 * L'errore viene **sempre rilanciato così com'è** (`HttpErrorResponse`): l'`authInterceptor`
 * che lo riceve dopo deve poter leggere `status === 401` per decidere il refresh, e le
 * feature usano `toApiError()` quando vogliono la forma normalizzata.
 */
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { ToastStore } from '../state/toast.store';
import { toApiError } from '../utils/api-error';
import { SILENT_HTTP_ERRORS } from '../utils/http-context';

/**
 * Codici che le feature gestiscono nel contesto: nessun toast automatico.
 * Chi aggiunge un codice qui si impegna a mostrarlo da qualche parte.
 */
const HANDLED_BY_FEATURES = new Set<string>([
  'VALIDATION_ERROR', // messaggi sotto i campi del form
  'OUT_OF_STOCK', // avviso sulla riga di carrello / bottone del prodotto
  'COUPON_INVALID', // avviso sotto il campo del codice sconto
  'CART_EMPTY', // il checkout rimanda al carrello
  'INVALID_CREDENTIALS', // form di login
  'EMAIL_ALREADY_USED', // form di registrazione
  'PAYMENT_FAILED', // schermata di pagamento, con il motivo del rifiuto
  'ILLEGAL_TRANSITION', // pannello ordini: la transizione non è offerta
  'TRACKING_REQUIRED', // form di spedizione admin
  'NOT_FOUND', // le pagine mostrano il proprio stato “non trovato”
]);

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toasts = inject(ToastStore);

  return next(req).pipe(
    catchError((error: unknown) => {
      // 401: se la sessione è recuperabile l'utente non deve vedere niente. Decide
      // l'`authInterceptor`, che è più esterno di questo nella catena.
      if (error instanceof HttpErrorResponse && error.status === 401) {
        return throwError(() => error);
      }

      if (req.context.get(SILENT_HTTP_ERRORS)) return throwError(() => error);

      const info = toApiError(error);
      if (!HANDLED_BY_FEATURES.has(info.code)) {
        toasts.error(titleFor(info.status), info.message);
      }

      return throwError(() => error);
    }),
  );
};

function titleFor(status: number): string {
  if (status === 0) return 'Connessione assente';
  if (status === 403) return 'Accesso negato';
  if (status === 409) return 'Operazione non possibile';
  if (status === 429) return 'Troppe richieste';
  if (status >= 500) return 'Errore del server';
  return 'Qualcosa è andato storto';
}
