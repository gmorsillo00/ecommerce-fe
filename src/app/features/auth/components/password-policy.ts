/**
 * Regole della password, **allineate al backend**.
 *
 * Il contratto (§ 3) e `validate_password_strength()` chiedono: minimo 8 caratteri, almeno
 * una lettera e almeno una cifra. Quelle tre sono `required: true` e bloccano il submit.
 * Le altre due (lunghezza generosa, un simbolo) sono consigli: alzano il punteggio mostrato
 * ma non impediscono la registrazione, perché inventare requisiti che il server non applica
 * significa rifiutare password che il server accetterebbe.
 */
import type { AbstractControl, ValidationErrors } from '@angular/forms';

export interface PasswordRule {
  readonly id: string;
  readonly label: string;
  readonly required: boolean;
  readonly test: (value: string) => boolean;
}

/** Massimo accettato dal backend (`MAX_PASSWORD_LEN`). */
export const PASSWORD_MAX_LENGTH = 200;

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    label: 'Almeno 8 caratteri',
    required: true,
    test: (value) => value.length >= 8,
  },
  {
    id: 'letter',
    label: 'Almeno una lettera',
    required: true,
    test: (value) => /\p{L}/u.test(value),
  },
  {
    id: 'digit',
    label: 'Almeno una cifra',
    required: true,
    test: (value) => /\d/.test(value),
  },
  {
    id: 'long',
    label: '12 caratteri o più (consigliato)',
    required: false,
    test: (value) => value.length >= 12,
  },
  {
    id: 'symbol',
    label: 'Un simbolo, es. ! ? # (consigliato)',
    required: false,
    test: (value) => /[^\p{L}\d\s]/u.test(value),
  },
];

/** `true` se la password soddisfa **tutte** le regole obbligatorie. */
export function passwordMeetsPolicy(value: string): boolean {
  return PASSWORD_RULES.filter((rule) => rule.required).every((rule) => rule.test(value));
}

/**
 * Punteggio 0..4 derivato dalle regole soddisfatte: serve solo all'indicatore visivo.
 * Non è un calcolo di entropia, ed è meglio non far finta che lo sia.
 */
export function passwordScore(value: string): number {
  if (!value) return 0;
  const satisfied = PASSWORD_RULES.filter((rule) => rule.test(value)).length;
  if (!passwordMeetsPolicy(value)) return Math.min(1, satisfied);
  // Politica rispettata: 2 di base, +1 per ciascun consiglio seguito.
  return Math.min(4, 2 + (satisfied - 3));
}

export const PASSWORD_SCORE_LABELS: readonly string[] = [
  'Troppo debole',
  'Debole',
  'Accettabile',
  'Buona',
  'Ottima',
];

/** Validatore riusabile: `passwordPolicyValidator` su ogni campo di nuova password. */
export function passwordPolicyValidator(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value : '';
  if (!value) return null; // il campo vuoto è già coperto da `Validators.required`
  return passwordMeetsPolicy(value) ? null : { passwordPolicy: true };
}

/**
 * Validatore di gruppo: due campi che devono coincidere. L'errore finisce sul controllo
 * di conferma (dove l'utente lo deve leggere), non sul gruppo.
 */
export function passwordsMatchValidator(
  passwordKey: string,
  confirmKey: string,
): (group: AbstractControl) => ValidationErrors | null {
  return (group: AbstractControl): ValidationErrors | null => {
    const password = group.get(passwordKey);
    const confirm = group.get(confirmKey);
    if (!password || !confirm) return null;

    const mismatch = Boolean(confirm.value) && password.value !== confirm.value;
    const errors = confirm.errors ?? {};
    const hadMismatch = 'passwordMismatch' in errors;

    if (mismatch && !hadMismatch) {
      confirm.setErrors({ ...errors, passwordMismatch: true });
    } else if (!mismatch && hadMismatch) {
      const { passwordMismatch: _removed, ...rest } = errors;
      confirm.setErrors(Object.keys(rest).length > 0 ? rest : null);
    }
    return null;
  };
}
