/**
 * Messaggi d'errore dei form, in italiano e in un solo posto.
 *
 * Due scelte da spiegare:
 *
 * 1. **I messaggi sono generici nel soggetto** («Questo campo è obbligatorio») invece di
 *    interpolare il nome del campo: in italiano il genere cambia l'aggettivo (obbligatori*o*
 *    / obbligatori*a*) e comporre la frase a runtime produce sempre un errore di concordanza.
 *    L'etichetta del campo è già lì, sopra il controllo.
 * 2. **L'errore compare solo quando il controllo è `touched`**: mentre si scrive un'email non
 *    si viene interrotti a metà parola. Al submit si chiama `markAllAsTouched()` e tutti i
 *    messaggi appaiono insieme.
 */
import type { AbstractControl } from '@angular/forms';

/** Chiave usata per gli errori che arrivano dal backend (422 con `details.fields`). */
export const SERVER_ERROR_KEY = 'server';

/**
 * Primo messaggio da mostrare per un controllo, o `null` se non c'è nulla da dire.
 * Funzione economica: si può chiamare dal template a ogni ciclo di rendering.
 */
export function controlError(control: AbstractControl | null | undefined): string | null {
  if (!control || !control.touched) return null;
  const errors = control.errors;
  if (!errors) return null;

  const server = errors[SERVER_ERROR_KEY];
  if (typeof server === 'string' && server) return server;

  if (errors['required']) return 'Questo campo è obbligatorio.';
  if (errors['email']) return 'Inserisci un indirizzo email valido, es. nome@dominio.it';
  if (errors['passwordPolicy']) return 'Almeno 8 caratteri, con una lettera e una cifra.';
  if (errors['passwordMismatch']) return 'Le due password non coincidono.';
  if (errors['province']) return 'Sigla della provincia: due lettere, es. MI';
  if (errors['postalCode']) return 'Il CAP non sembra valido: cinque cifre, es. 20129';

  const min = errors['minlength'] as { requiredLength?: number } | undefined;
  if (min?.requiredLength) return `Servono almeno ${min.requiredLength} caratteri.`;

  const max = errors['maxlength'] as { requiredLength?: number } | undefined;
  if (max?.requiredLength) return `Non più di ${max.requiredLength} caratteri.`;

  if (errors['pattern']) return 'Il formato non è valido.';
  return 'Valore non valido.';
}

/**
 * Applica al controllo un messaggio arrivato dal server e lo marca `touched`, così il
 * messaggio è visibile subito senza che l'utente debba toccare il campo.
 */
export function setServerError(control: AbstractControl | null | undefined, message: string): void {
  if (!control) return;
  control.setErrors({ ...(control.errors ?? {}), [SERVER_ERROR_KEY]: message });
  control.markAsTouched();
}

/**
 * Toglie l'errore del server (da chiamare quando il campo cambia): senza questo, un 409
 * «email già usata» resterebbe attaccato al campo anche dopo averlo corretto.
 */
export function clearServerError(control: AbstractControl | null | undefined): void {
  if (!control?.errors) return;
  if (!(SERVER_ERROR_KEY in control.errors)) return;
  const { [SERVER_ERROR_KEY]: _removed, ...rest } = control.errors;
  control.setErrors(Object.keys(rest).length > 0 ? rest : null);
}
