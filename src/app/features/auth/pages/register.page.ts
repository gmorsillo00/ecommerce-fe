/**
 * Registrazione.
 *
 * I requisiti della password sono **mostrati e spuntati mentre si scrive** (vedi
 * `password-policy.ts`, allineato a `validate_password_strength()` del backend): l'utente non
 * scopre al submit che gli serviva una cifra.
 *
 * Errori del server tradotti dove servono:
 * - 409 `EMAIL_ALREADY_USED` → messaggio **sul campo email** più l'invito ad accedere;
 * - 422 `VALIDATION_ERROR` → `details.fields` mappato sui controlli con `fieldErrors()`.
 */
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthStore } from '../../../core/state/auth.store';
import { fieldErrors, toApiError, type ApiErrorInfo } from '../../../core/utils';
import { UiButton, UiInput } from '../../../shared/ui';
import { AuthShell, type AuthHighlight } from '../components/auth-shell';
import { clearServerError, controlError, setServerError } from '../components/form-errors';
import { PASSWORD_MAX_LENGTH, passwordPolicyValidator } from '../components/password-policy';
import { PasswordStrength } from '../components/password-strength';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, AuthShell, PasswordStrength, UiButton, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <app-auth-shell
      eyebrow="Nuovo account"
      heading="Crea il tuo account"
      subheading="Serve un minuto. Ti chiediamo solo il necessario per spedirti gli ordini."
      panelEyebrow="Aurelia"
      panelHeading="Oggetti scelti uno per uno, per case in cui si vive davvero."
      panelBody="Con un account tieni traccia degli acquisti e ritrovi i tuoi indirizzi alla cassa, senza riscriverli."
      [highlights]="highlights"
    >
      @if (serverError(); as message) {
        <div
          class="mb-6 flex items-start gap-3 rounded-xl border border-danger/20 bg-danger-subtle px-4 py-3 text-sm text-danger"
          role="alert"
        >
          <svg
            class="mt-0.5 size-4 shrink-0"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm.75 3.25v4.5h-1.5v-4.5h1.5Zm0 5.75v1.5h-1.5v-1.5h1.5Z"
            />
          </svg>
          <div>
            <p>{{ message }}</p>
            @if (emailTaken()) {
              <a
                [routerLink]="['/accedi']"
                [queryParams]="linkParams()"
                class="mt-1 inline-block font-medium underline decoration-1 underline-offset-4 hover:decoration-2 focus-ring"
              >
                Accedi con questa email
              </a>
            }
          </div>
        </div>
      }

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="space-y-5">
        <ui-input
          label="Nome e cognome"
          formControlName="full_name"
          autocomplete="name"
          placeholder="Martina Rossi"
          required
          [error]="fieldError('full_name')"
        />

        <ui-input
          label="Email"
          type="email"
          formControlName="email"
          autocomplete="email"
          inputmode="email"
          placeholder="nome@dominio.it"
          hint="La usiamo per la conferma d'ordine e per l'accesso."
          required
          [error]="fieldError('email')"
        />

        <div>
          <ui-input
            label="Password"
            [type]="passwordVisible() ? 'text' : 'password'"
            formControlName="password"
            autocomplete="new-password"
            [maxlength]="passwordMaxLength"
            required
            withSuffix
            [error]="fieldError('password')"
          >
            <button
              slot="suffix"
              type="button"
              class="grid size-8 place-items-center rounded-md text-muted transition-colors duration-150 hover:text-strong focus-ring motion-reduce:transition-none"
              [attr.aria-label]="passwordVisible() ? 'Nascondi la password' : 'Mostra la password'"
              [attr.aria-pressed]="passwordVisible()"
              (click)="togglePassword()"
            >
              @if (passwordVisible()) {
                <svg
                  class="size-4"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path d="M3 3l14 14M8.2 8.4a2.4 2.4 0 0 0 3.4 3.4" />
                  <path
                    d="M6.1 6.2C4.4 7.2 3 8.7 2.2 10c1.5 2.6 4.4 4.6 7.8 4.6 1.2 0 2.3-.2 3.3-.7M13.9 13.8c1.7-1 3.1-2.5 3.9-3.8-1.5-2.6-4.4-4.6-7.8-4.6-.6 0-1.2.1-1.8.2"
                  />
                </svg>
              } @else {
                <svg
                  class="size-4"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path
                    d="M2.2 10C3.7 7.4 6.6 5.4 10 5.4s6.3 2 7.8 4.6c-1.5 2.6-4.4 4.6-7.8 4.6S3.7 12.6 2.2 10Z"
                  />
                  <circle cx="10" cy="10" r="2.4" />
                </svg>
              }
            </button>
          </ui-input>

          <div class="mt-3">
            <app-password-strength [value]="passwordValue()" />
          </div>
        </div>

        <ui-button type="submit" size="lg" fullWidth [loading]="submitting()">
          Crea l'account
        </ui-button>

        <p class="text-xs leading-relaxed text-muted">
          Creando l'account accetti le condizioni di vendita. Niente email promozionali: ti
          scriviamo solo per i tuoi ordini.
        </p>
      </form>

      <p class="mt-6 border-t border-subtle pt-6 text-center text-sm text-muted">
        Hai già un account?
        <a
          [routerLink]="['/accedi']"
          [queryParams]="linkParams()"
          class="font-medium text-brand underline decoration-1 underline-offset-4 hover:decoration-2 focus-ring"
        >
          Accedi
        </a>
      </p>
    </app-auth-shell>
  `,
})
export class RegisterPage {
  /** Query param `?redirect=`: propagato dal login, per tornare al checkout dopo l'iscrizione. */
  readonly redirect = input<string | null>(null);

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  protected readonly passwordMaxLength = PASSWORD_MAX_LENGTH;

  protected readonly highlights: readonly AuthHighlight[] = [
    {
      title: 'Nessun dato superfluo',
      body: 'Nome, email e password: l’indirizzo lo aggiungi quando serve.',
    },
    {
      title: 'Storico completo',
      body: 'Ogni ordine con articoli, prezzi e stato, anche a distanza di mesi.',
    },
    {
      title: 'Cancellazione in un clic',
      body: 'Puoi eliminare l’account quando vuoi, dal tuo profilo.',
    },
  ];

  protected readonly form = this.fb.group({
    full_name: this.fb.control('', [Validators.required, Validators.maxLength(120)]),
    email: this.fb.control('', [Validators.required, Validators.email]),
    password: this.fb.control('', [
      Validators.required,
      Validators.maxLength(PASSWORD_MAX_LENGTH),
      passwordPolicyValidator,
    ]),
  });

  /**
   * Valore della password come signal: l'indicatore di robustezza si aggiorna a ogni tasto.
   * `valueChanges` non emette il valore corrente alla sottoscrizione, da cui `initialValue`.
   */
  protected readonly passwordValue = toSignal(this.form.controls.password.valueChanges, {
    initialValue: '',
  });

  protected readonly submitting = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly emailTaken = signal(false);

  constructor() {
    afterNextRender(() => {
      if (this.auth.isAuthenticated()) void this.router.navigateByUrl(this.target());
    });
  }

  protected fieldError(control: 'full_name' | 'email' | 'password'): string | null {
    return controlError(this.form.controls[control]);
  }

  protected linkParams(): Record<string, string> {
    const redirect = this.redirect();
    return redirect ? { redirect } : {};
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected submit(): void {
    if (this.submitting()) return;

    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.resetServerFeedback();
    this.submitting.set(true);

    const { full_name, email, password } = this.form.getRawValue();
    this.auth.register({ full_name: full_name.trim(), email: email.trim(), password }).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigateByUrl(this.target());
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.applyServerError(error);
      },
    });
  }

  private applyServerError(error: unknown): void {
    const info = toApiError(error);

    if (info.code === 'EMAIL_ALREADY_USED') {
      this.emailTaken.set(true);
      setServerError(this.form.controls.email, 'Questa email è già registrata.');
      this.serverError.set('Esiste già un account con questa email.');
      return;
    }

    if (info.code === 'VALIDATION_ERROR') {
      const fields = fieldErrors(error);
      let matched = false;
      for (const [field, message] of Object.entries(fields)) {
        const control = this.form.get(field);
        if (control) {
          setServerError(control, message);
          matched = true;
        }
      }
      this.serverError.set(matched ? 'Controlla i campi evidenziati.' : this.describe(info));
      return;
    }

    this.serverError.set(this.describe(info));
  }

  private resetServerFeedback(): void {
    this.serverError.set(null);
    this.emailTaken.set(false);
    clearServerError(this.form.controls.full_name);
    clearServerError(this.form.controls.email);
    clearServerError(this.form.controls.password);
  }

  private target(): string {
    const raw = this.redirect();
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/account';
    return raw;
  }

  private describe(info: ApiErrorInfo): string {
    switch (info.code) {
      case 'RATE_LIMITED':
        return 'Troppe richieste: attendi qualche istante e riprova.';
      default:
        return info.message;
    }
  }
}
