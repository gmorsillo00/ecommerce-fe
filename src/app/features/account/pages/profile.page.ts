/**
 * Profilo: dati personali, cambio password, eliminazione dell'account.
 *
 * Tre form separati con tre bottoni separati. È deliberato: nome/email e password sono due
 * endpoint diversi (`PATCH /profile`, `POST /profile/change-password`) con due esiti diversi,
 * e un unico «Salva» che fa entrambe le cose costringe poi a spiegare all'utente quale metà
 * è andata a buon fine.
 *
 * L'eliminazione dell'account dice **esattamente** ciò che il backend fa: i dati personali
 * vengono anonimizzati e le sessioni revocate, gli ordini restano registrati per obbligo
 * fiscale (API_CONTRACT § 7).
 */
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import { ProfileApi } from '../../../core/api/profile.service';
import { AuthStore } from '../../../core/state/auth.store';
import { ToastStore } from '../../../core/state/toast.store';
import { fieldErrors, toApiError } from '../../../core/utils';
import { UiButton, UiCard, UiCheckbox, UiInput } from '../../../shared/ui';
import { clearServerError, controlError, setServerError } from '../../auth/components/form-errors';
import {
  PASSWORD_MAX_LENGTH,
  passwordPolicyValidator,
  passwordsMatchValidator,
} from '../../auth/components/password-policy';
import { PasswordStrength } from '../../auth/components/password-strength';
import { AccountStore } from '../components/account.store';
import { ConfirmDialog } from '../components/confirm-dialog';

@Component({
  selector: 'app-profile',
  imports: [
    ReactiveFormsModule,
    ConfirmDialog,
    PasswordStrength,
    UiButton,
    UiCard,
    UiCheckbox,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="space-y-6">
      <!-- ── Dati personali ─────────────────────────────────────────────── -->
      <ui-card title="Dati personali" subtitle="Come ti chiamiamo e dove ti scriviamo">
        <form [formGroup]="detailsForm" (ngSubmit)="saveDetails()" novalidate class="space-y-5">
          <ui-input
            label="Nome e cognome"
            formControlName="full_name"
            autocomplete="name"
            [maxlength]="120"
            required
            [error]="detailsError('full_name')"
          />
          <ui-input
            label="Email"
            type="email"
            formControlName="email"
            autocomplete="email"
            inputmode="email"
            hint="Cambiandola userai la nuova email anche per accedere."
            required
            [error]="detailsError('email')"
          />

          <div class="flex flex-wrap items-center gap-3">
            <ui-button type="submit" [loading]="savingDetails()" [disabled]="!detailsChanged()">
              Salva le modifiche
            </ui-button>
            @if (!detailsChanged()) {
              <p class="text-xs text-muted">Nessuna modifica da salvare.</p>
            }
          </div>
        </form>
      </ui-card>

      <!-- ── Password ───────────────────────────────────────────────────── -->
      <ui-card title="Password" subtitle="Serve la password attuale per confermare che sei tu">
        <form [formGroup]="passwordForm" (ngSubmit)="changePassword()" novalidate class="space-y-5">
          <ui-input
            label="Password attuale"
            type="password"
            formControlName="current_password"
            autocomplete="current-password"
            required
            [error]="passwordError('current_password')"
          />

          <div>
            <ui-input
              label="Nuova password"
              type="password"
              formControlName="new_password"
              autocomplete="new-password"
              [maxlength]="passwordMaxLength"
              required
              [error]="passwordError('new_password')"
            />
            <div class="mt-3">
              <app-password-strength [value]="newPasswordValue()" />
            </div>
          </div>

          <ui-input
            label="Ripeti la nuova password"
            type="password"
            formControlName="confirm_password"
            autocomplete="new-password"
            required
            [error]="passwordError('confirm_password')"
          />

          <ui-button type="submit" [loading]="savingPassword()">Aggiorna la password</ui-button>
        </form>
      </ui-card>

      <!-- ── Eliminazione dell'account ──────────────────────────────────── -->
      <section class="rounded-xl border border-danger/25 bg-surface-raised shadow-xs">
        <header class="border-b border-danger/20 px-4 py-3 sm:px-5">
          <h3 class="text-base font-semibold text-danger">Elimina account</h3>
          <p class="mt-0.5 text-xs text-muted">Operazione definitiva: leggi cosa comporta.</p>
        </header>

        <div class="p-4 sm:p-5">
          <ul class="space-y-2.5 text-sm text-default">
            <li class="flex gap-2.5">
              <span class="mt-2 size-1.5 shrink-0 rounded-full bg-danger" aria-hidden="true"></span>
              <span>
                <strong class="font-semibold text-strong"
                  >I dati personali vengono anonimizzati:</strong
                >
                nome, email, telefono e indirizzi non sono più associati a te e non potrai più
                accedere con queste credenziali.
              </span>
            </li>
            <li class="flex gap-2.5">
              <span class="mt-2 size-1.5 shrink-0 rounded-full bg-danger" aria-hidden="true"></span>
              <span>
                <strong class="font-semibold text-strong">Gli ordini restano registrati:</strong>
                i documenti fiscali vanno conservati per legge, quindi gli ordini già effettuati
                non vengono cancellati — restano senza i tuoi dati identificativi.
              </span>
            </li>
            <li class="flex gap-2.5">
              <span class="mt-2 size-1.5 shrink-0 rounded-full bg-danger" aria-hidden="true"></span>
              <span>
                <strong class="font-semibold text-strong">Le sessioni vengono revocate</strong>
                su tutti i dispositivi. L'operazione non è reversibile.
              </span>
            </li>
          </ul>

          <div class="mt-5">
            <ui-button variant="danger" (click)="openDelete()">Elimina il mio account</ui-button>
          </div>
        </div>
      </section>
    </div>

    <!-- Conferma: password + spunta esplicita, entrambe obbligatorie -->
    <app-confirm-dialog
      [(open)]="deleteOpen"
      title="Eliminare l'account?"
      description="Conferma con la tua password. Non si torna indietro."
      confirmLabel="Elimina definitivamente"
      cancelLabel="No, mantieni l'account"
      destructive
      size="md"
      [loading]="deleting()"
      [confirmDisabled]="deleteBlocked()"
      [errorMessage]="deleteError()"
      (confirm)="confirmDelete()"
    >
      <form [formGroup]="deleteForm" class="space-y-4" novalidate>
        <p class="text-sm text-default">
          I dati personali vengono anonimizzati, gli ordini restano registrati per obbligo
          fiscale. L'accesso con
          <span class="font-medium text-strong">{{ currentEmail() }}</span>
          non funzionerà più.
        </p>

        <ui-input
          label="La tua password"
          type="password"
          formControlName="password"
          autocomplete="current-password"
          required
          [error]="deleteFieldError()"
        />

        <ui-checkbox
          label="Ho capito che l'operazione è definitiva"
          formControlName="acknowledged"
        />
      </form>
    </app-confirm-dialog>
  `,
})
export class ProfilePage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ProfileApi);
  private readonly account = inject(AccountStore);
  private readonly auth = inject(AuthStore);
  private readonly toasts = inject(ToastStore);
  private readonly router = inject(Router);

  protected readonly passwordMaxLength = PASSWORD_MAX_LENGTH;

  // ── Dati personali ────────────────────────────────────────────────────

  protected readonly detailsForm = this.fb.group({
    full_name: this.fb.control('', [Validators.required, Validators.maxLength(120)]),
    email: this.fb.control('', [Validators.required, Validators.email]),
  });

  protected readonly savingDetails = signal(false);

  private readonly detailsValue = toSignal(this.detailsForm.valueChanges, {
    initialValue: this.detailsForm.getRawValue(),
  });

  /** Il bottone resta spento finché non c'è davvero qualcosa da salvare. */
  protected readonly detailsChanged = computed(() => {
    const current = this.detailsValue();
    const profile = this.account.profile();
    if (!profile) return false;
    return (
      (current.full_name ?? '').trim() !== profile.full_name ||
      (current.email ?? '').trim() !== profile.email
    );
  });

  // ── Password ──────────────────────────────────────────────────────────

  protected readonly passwordForm = this.fb.group(
    {
      current_password: this.fb.control('', [Validators.required]),
      new_password: this.fb.control('', [
        Validators.required,
        Validators.maxLength(PASSWORD_MAX_LENGTH),
        passwordPolicyValidator,
      ]),
      confirm_password: this.fb.control('', [Validators.required]),
    },
    { validators: [passwordsMatchValidator('new_password', 'confirm_password')] },
  );

  protected readonly savingPassword = signal(false);

  protected readonly newPasswordValue = toSignal(
    this.passwordForm.controls.new_password.valueChanges,
    { initialValue: '' },
  );

  // ── Eliminazione ──────────────────────────────────────────────────────

  protected readonly deleteForm = this.fb.group({
    password: this.fb.control('', [Validators.required]),
    acknowledged: this.fb.control(false, [Validators.requiredTrue]),
  });

  protected readonly deleteOpen = signal(false);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  private readonly deleteValue = toSignal(this.deleteForm.valueChanges, {
    initialValue: this.deleteForm.getRawValue(),
  });

  /** Conferma disabilitata finché password e spunta non ci sono entrambe. */
  protected readonly deleteBlocked = computed(() => {
    const value = this.deleteValue();
    return !value.password || value.acknowledged !== true;
  });

  protected readonly currentEmail = computed(
    () => this.account.email() || this.auth.user()?.email || 'la tua email',
  );

  constructor() {
    // Prefill immediato con l'utente già in sessione (`AuthStore` lo ripristina da
    // `localStorage`): i campi non restano vuoti mentre `GET /profile` è in volo.
    const user = this.auth.user();
    if (user) {
      this.detailsForm.setValue({ full_name: user.full_name, email: user.email });
      this.detailsForm.markAsPristine();
    }

    // Il form si riempie quando il profilo arriva (o subito, se il layout l'ha già caricato).
    // Se l'utente ha già iniziato a scrivere (`dirty`) non si sovrascrive nulla: `dirty` non
    // è un signal, quindi l'effect si riesegue solo quando cambia il profilo.
    effect(() => {
      const profile = this.account.profile();
      if (!profile || this.detailsForm.dirty) return;
      this.detailsForm.setValue({ full_name: profile.full_name, email: profile.email });
      this.detailsForm.markAsPristine();
    });

    afterNextRender(() => this.account.load());
  }

  // ── Dati personali ────────────────────────────────────────────────────

  protected detailsError(control: 'full_name' | 'email'): string | null {
    return controlError(this.detailsForm.controls[control]);
  }

  protected saveDetails(): void {
    if (this.savingDetails()) return;
    this.detailsForm.markAllAsTouched();
    if (this.detailsForm.invalid || !this.detailsChanged()) return;

    clearServerError(this.detailsForm.controls.full_name);
    clearServerError(this.detailsForm.controls.email);
    this.savingDetails.set(true);

    const profile = this.account.profile();
    const { full_name, email } = this.detailsForm.getRawValue();
    // PATCH parziale: si mandano solo i campi cambiati, come previsto dal contratto.
    const payload: { full_name?: string; email?: string } = {};
    if (!profile || full_name.trim() !== profile.full_name) payload.full_name = full_name.trim();
    if (!profile || email.trim() !== profile.email) payload.email = email.trim();

    this.api.update(payload).subscribe({
      next: (user) => {
        this.savingDetails.set(false);
        this.account.apply(user);
        this.detailsForm.setValue({ full_name: user.full_name, email: user.email });
        this.detailsForm.markAsPristine();
        // La testata legge nome e iniziali da `AuthStore`: senza questo resterebbero i vecchi.
        this.auth.loadMe().subscribe();
        this.toasts.success('Profilo aggiornato', 'I nuovi dati sono già attivi.');
      },
      error: (error: unknown) => {
        this.savingDetails.set(false);
        const info = toApiError(error);

        if (info.code === 'EMAIL_ALREADY_USED') {
          setServerError(
            this.detailsForm.controls.email,
            'Questa email è già usata da un altro account.',
          );
          return;
        }
        if (info.code === 'VALIDATION_ERROR') {
          const fields = fieldErrors(error);
          let matched = false;
          for (const [field, message] of Object.entries(fields)) {
            const control = this.detailsForm.get(field);
            if (!control) continue;
            setServerError(control, message);
            matched = true;
          }
          if (matched) return;
        }
        this.toasts.error('Modifica non salvata', info.message);
      },
    });
  }

  // ── Password ──────────────────────────────────────────────────────────

  protected passwordError(
    control: 'current_password' | 'new_password' | 'confirm_password',
  ): string | null {
    return controlError(this.passwordForm.controls[control]);
  }

  protected changePassword(): void {
    if (this.savingPassword()) return;
    this.passwordForm.markAllAsTouched();
    if (this.passwordForm.invalid) return;

    clearServerError(this.passwordForm.controls.current_password);
    this.savingPassword.set(true);

    const { current_password, new_password } = this.passwordForm.getRawValue();
    this.api.changePassword({ current_password, new_password }).subscribe({
      next: () => {
        this.savingPassword.set(false);
        this.passwordForm.reset({
          current_password: '',
          new_password: '',
          confirm_password: '',
        });
        this.toasts.success('Password aggiornata', 'Usala al prossimo accesso.');
      },
      error: (error: unknown) => {
        this.savingPassword.set(false);
        const info = toApiError(error);

        // 401 `INVALID_CREDENTIALS` qui vuol dire una cosa sola: password attuale sbagliata.
        if (info.status === 401) {
          setServerError(
            this.passwordForm.controls.current_password,
            'La password attuale non è corretta.',
          );
          this.passwordForm.controls.current_password.reset('');
          return;
        }
        if (info.code === 'VALIDATION_ERROR') {
          const message = fieldErrors(error)['new_password'];
          if (message) {
            setServerError(this.passwordForm.controls.new_password, message);
            return;
          }
        }
        this.toasts.error('Password non aggiornata', info.message);
      },
    });
  }

  // ── Eliminazione ──────────────────────────────────────────────────────

  protected deleteFieldError(): string | null {
    return controlError(this.deleteForm.controls.password);
  }

  protected openDelete(): void {
    this.deleteForm.reset({ password: '', acknowledged: false });
    this.deleteError.set(null);
    this.deleteOpen.set(true);
  }

  protected confirmDelete(): void {
    if (this.deleting()) return;
    this.deleteForm.markAllAsTouched();
    if (this.deleteForm.invalid) return;

    this.deleting.set(true);
    this.deleteError.set(null);

    this.api.deleteAccount({ password: this.deleteForm.getRawValue().password }).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteOpen.set(false);
        // `logout()` pulisce sessione e carrello; il 401 della chiamata (i token sono già
        // revocati lato server) è previsto e assorbito dallo store.
        this.auth.logout();
        this.toasts.info(
          'Account eliminato',
          'I dati personali sono stati anonimizzati. Ci dispiace vederti andare.',
        );
        void this.router.navigateByUrl('/');
      },
      error: (error: unknown) => {
        this.deleting.set(false);
        const info = toApiError(error);
        this.deleteError.set(
          info.status === 401
            ? 'La password non è corretta: l’account non è stato eliminato.'
            : info.message,
        );
      },
    });
  }
}
