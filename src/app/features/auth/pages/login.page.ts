/**
 * Accesso.
 *
 * Note che contano:
 * - la pagina è **renderizzata dal server** (`RenderMode.Server` per tutto ciò che non è
 *   `/account/**` o `/admin/**`): il form e il riquadro delle credenziali demo sono nell'HTML
 *   della prima risposta, non compaiono dopo l'idratazione;
 * - `?redirect=` riporta l'utente dove è stato fermato (lo scrivono `authGuard` e
 *   `authInterceptor`). Il valore viene **validato**: solo path assoluti della stessa
 *   applicazione, altrimenti si torna in `/account`. Un redirect aperto su una pagina di
 *   login è un vettore di phishing, non un dettaglio;
 * - la fusione del carrello anonimo non è compito di questa pagina: `AuthStore.login()`
 *   chiama `CartStore.merge()`, che salva il nuovo token e aggiorna `itemCount()` — cioè il
 *   badge della testata — appena la risposta arriva;
 * - niente `updateOn: 'blur'` sui campi: con l'invio da tastiera il valore digitato non
 *   verrebbe committato prima del submit e si spedirebbe un campo vuoto. Il rumore si
 *   riduce mostrando gli errori solo quando il controllo è `touched`.
 */
import { ChangeDetectionStrategy, Component, afterNextRender, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthStore } from '../../../core/state/auth.store';
import { toApiError, type ApiErrorInfo } from '../../../core/utils';
import { UiButton, UiInput } from '../../../shared/ui';
import { AuthShell, type AuthHighlight } from '../components/auth-shell';
import { DemoCredentials } from '../components/demo-credentials';
import { clearServerError, controlError } from '../components/form-errors';

const DEMO_EMAIL = 'cliente@alba.test';
const DEMO_PASSWORD = 'Cliente1234';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, AuthShell, DemoCredentials, UiButton, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <app-auth-shell
      eyebrow="Area clienti"
      heading="Bentornato"
      subheading="Accedi per seguire i tuoi ordini, salvare gli indirizzi e completare l'acquisto più in fretta."
      panelEyebrow="Aurelia"
      panelHeading="Il tuo account tiene insieme tutto quello che hai scelto."
      panelBody="Ordini, indirizzi e resi in un unico posto: nessun numero d'ordine da cercare nella posta."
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
          <span>{{ message }}</span>
        </div>
      }

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="space-y-5">
        <ui-input
          label="Email"
          type="email"
          formControlName="email"
          autocomplete="email"
          inputmode="email"
          placeholder="nome@dominio.it"
          required
          [error]="fieldError('email')"
        />

        <ui-input
          label="Password"
          [type]="passwordVisible() ? 'text' : 'password'"
          formControlName="password"
          autocomplete="current-password"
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
                <path d="M2.2 10C3.7 7.4 6.6 5.4 10 5.4s6.3 2 7.8 4.6c-1.5 2.6-4.4 4.6-7.8 4.6S3.7 12.6 2.2 10Z" />
                <circle cx="10" cy="10" r="2.4" />
              </svg>
            }
          </button>
        </ui-input>

        <ui-button type="submit" size="lg" fullWidth [loading]="submitting()">Accedi</ui-button>
      </form>

      <p class="mt-6 text-center text-sm text-muted">
        Non hai ancora un account?
        <a
          [routerLink]="['/registrati']"
          [queryParams]="linkParams()"
          class="font-medium text-brand underline decoration-1 underline-offset-4 hover:decoration-2 focus-ring"
        >
          Creane uno in un minuto
        </a>
      </p>

      <div class="mt-8 border-t border-subtle pt-6">
        <app-demo-credentials
          [email]="demoEmail"
          [password]="demoPassword"
          (fill)="useDemoCredentials()"
        />
      </div>
    </app-auth-shell>
  `,
})
export class LoginPage {
  /** Query param `?redirect=`: pagina da cui l'utente è stato rimandato al login. */
  readonly redirect = input<string | null>(null);

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  protected readonly demoEmail = DEMO_EMAIL;
  protected readonly demoPassword = DEMO_PASSWORD;

  protected readonly highlights: readonly AuthHighlight[] = [
    { title: 'Stato dell’ordine sempre aggiornato', body: 'Dalla conferma alla consegna, con il tracking del vettore.' },
    { title: 'Checkout in tre campi', body: 'Gli indirizzi salvati si ripresentano da soli alla cassa.' },
    { title: 'Resi entro 30 giorni', body: 'Assistenza in italiano, risposta entro un giorno lavorativo.' },
  ];

  protected readonly form = this.fb.group({
    email: this.fb.control('', [Validators.required, Validators.email]),
    password: this.fb.control('', [Validators.required]),
  });

  protected readonly submitting = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly serverError = signal<string | null>(null);

  constructor() {
    // Chi è già autenticato non ha nulla da fare qui. Il controllo vive in `afterNextRender`
    // per due motivi: sul server la sessione non esiste (si renderizzerebbe comunque il
    // form) e così il template non ha rami condizionati allo stato di autenticazione, che
    // in idratazione differirebbe fra server e browser.
    afterNextRender(() => {
      if (this.auth.isAuthenticated()) void this.router.navigateByUrl(this.target());
    });
  }

  protected fieldError(control: 'email' | 'password'): string | null {
    return controlError(this.form.controls[control]);
  }

  /** Query param da propagare al link di registrazione, così il redirect non si perde. */
  protected linkParams(): Record<string, string> {
    const redirect = this.redirect();
    return redirect ? { redirect } : {};
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected useDemoCredentials(): void {
    this.form.setValue({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
    this.form.markAsPristine();
    this.serverError.set(null);
  }

  protected submit(): void {
    if (this.submitting()) return;

    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.serverError.set(null);
    clearServerError(this.form.controls.email);
    this.submitting.set(true);

    const { email, password } = this.form.getRawValue();
    this.auth.login({ email: email.trim(), password }).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigateByUrl(this.target());
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.serverError.set(this.describe(toApiError(error)));
        this.form.controls.password.reset('');
      },
    });
  }

  /**
   * Destinazione dopo l'accesso. Si accettano **solo** path interni: nessun `//host`,
   * nessuno schema, niente che possa portare fuori dal sito.
   */
  private target(): string {
    const raw = this.redirect();
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/account';
    return raw;
  }

  private describe(info: ApiErrorInfo): string {
    switch (info.code) {
      case 'INVALID_CREDENTIALS':
        return 'Email o password non corretti. Controlla i dati e riprova.';
      case 'RATE_LIMITED':
        return 'Troppi tentativi di accesso: attendi qualche istante e riprova.';
      case 'VALIDATION_ERROR':
        return 'Controlla i campi: l’email non sembra in un formato valido.';
      default:
        return info.message;
    }
  }
}
