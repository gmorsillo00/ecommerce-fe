/**
 * Chiavi di idempotenza generate dal client.
 *
 * Il contratto le richiede su creazione ordine e conferma pagamento: ripetere la stessa
 * chiave deve restituire la **stessa** risposta senza effetti duplicati. Per questo la
 * chiave va generata **una volta** per tentativo dell'utente e riusata su ogni retry —
 * non rigenerata a ogni invio, altrimenti l'idempotenza non serve a niente.
 */

/** UUID v4. `crypto.randomUUID` esiste sia nel browser sia in Node 24; il resto è riserva. */
export function newIdempotencyKey(): string {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  if (cryptoRef?.randomUUID) return cryptoRef.randomUUID();

  if (cryptoRef?.getRandomValues) {
    const bytes = cryptoRef.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  // Ultima spiaggia (ambienti senza WebCrypto): unicità sufficiente per una chiave di richiesta.
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}-${Math.random()
    .toString(16)
    .slice(2, 10)}`;
}

/** Nome dell'header, per non riscriverlo a mano in tre punti diversi. */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';
