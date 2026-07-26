/**
 * Form recensione, per chi è autenticato.
 *
 * - il voto è un `ui-rating` interattivo (radiogroup accessibile), non una select: si tocca
 *   una stella e si è fatto;
 * - gli errori compaiono **dopo il primo invio**, non mentre si scrive: un form che protesta
 *   alla terza lettera è un form che si abbandona;
 * - i messaggi dicono cosa fare, non «campo non valido»;
 * - il form non chiama l'API: emette `submitted` e la pagina se ne occupa. È lei che sa che
 *   dopo una recensione va ricaricata anche la media del prodotto.
 */
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import type { ReviewInput } from '../../../core/api/models';
import { UiButton, UiInput, UiRating, UiTextarea } from '../../../shared/ui';

const BODY_MIN = 20;
const BODY_MAX = 2000;
const TITLE_MAX = 120;

@Component({
  selector: 'app-review-form',
  imports: [ReactiveFormsModule, UiButton, UiInput, UiRating, UiTextarea],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <form
      class="rounded-xl border border-subtle bg-surface-raised p-4 sm:p-5"
      [formGroup]="form"
      (ngSubmit)="submit()"
    >
      <h3 class="text-base font-semibold text-strong">La tua recensione</h3>
      <p class="mt-1 text-xs text-muted">
        Racconta com'è dopo qualche settimana d'uso: è la parte che gli altri cercano.
      </p>

      <div class="mt-4">
        <p class="mb-1.5 text-xs font-medium tracking-wide text-muted uppercase">Voto</p>
        <ui-rating
          [value]="rating()"
          (valueChange)="rating.set($event)"
          [readonly]="false"
          size="lg"
          label="Voto da 1 a 5 stelle"
        />
        @if (ratingError(); as message) {
          <p class="mt-1.5 text-xs font-medium text-danger" role="alert">{{ message }}</p>
        }
      </div>

      <ui-input
        class="mt-4"
        label="Titolo"
        formControlName="title"
        placeholder="In una riga"
        [maxlength]="titleMax"
        hint="Facoltativo"
      />

      <ui-textarea
        class="mt-4"
        label="Recensione"
        formControlName="body"
        required
        [rows]="5"
        [maxlength]="bodyMax"
        placeholder="Com'è al tatto, quanto è comodo, cosa cambieresti…"
        [error]="bodyError()"
      />

      @if (errorMessage(); as message) {
        <p class="mt-4 rounded-lg bg-danger-subtle px-3 py-2 text-sm text-danger" role="alert">
          {{ message }}
        </p>
      }

      <div class="mt-5 flex items-center gap-3">
        <ui-button type="submit" [loading]="submitting()">Pubblica la recensione</ui-button>
        <ui-button variant="ghost" (click)="cancelled.emit()">Annulla</ui-button>
      </div>
    </form>
  `,
})
export class ReviewForm {
  readonly submitting = input(false);
  readonly errorMessage = input<string | null>(null);

  readonly submitted = output<ReviewInput>();
  readonly cancelled = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly titleMax = TITLE_MAX;
  protected readonly bodyMax = BODY_MAX;

  protected readonly rating = signal(0);

  /** `true` dal primo tentativo di invio: è la soglia oltre la quale gli errori si mostrano. */
  private readonly attempted = signal(false);

  protected readonly form = this.fb.group({
    title: this.fb.control('', [Validators.maxLength(TITLE_MAX)]),
    body: this.fb.control('', [
      Validators.required,
      Validators.minLength(BODY_MIN),
      Validators.maxLength(BODY_MAX),
    ]),
  });

  /** Ponte fra il form e i signal: `toSignal` si disiscrive da solo alla distruzione. */
  private readonly value = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly ratingError = computed(() =>
    this.attempted() && this.rating() < 1 ? 'Scegli un voto da 1 a 5 stelle.' : null,
  );

  protected readonly bodyError = computed(() => {
    if (!this.attempted()) return null;
    const body = (this.value().body ?? '').trim();
    if (body.length === 0) return 'Scrivi qualche riga: senza testo la recensione non aiuta.';
    if (body.length < BODY_MIN) return `Almeno ${BODY_MIN} caratteri, ora sono ${body.length}.`;
    if (body.length > BODY_MAX) return `Massimo ${BODY_MAX} caratteri.`;
    return null;
  });

  protected submit(): void {
    this.attempted.set(true);
    const { title, body } = this.form.getRawValue();
    const trimmedBody = body.trim();
    if (this.rating() < 1 || trimmedBody.length < BODY_MIN || trimmedBody.length > BODY_MAX) return;

    const trimmedTitle = title.trim();
    this.submitted.emit({
      rating: this.rating(),
      body: trimmedBody,
      ...(trimmedTitle ? { title: trimmedTitle } : {}),
    });
  }

  /** Riporta il form allo stato iniziale dopo un invio riuscito. */
  reset(): void {
    this.form.reset({ title: '', body: '' });
    this.rating.set(0);
    this.attempted.set(false);
  }
}
