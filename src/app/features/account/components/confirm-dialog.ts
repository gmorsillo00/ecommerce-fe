/**
 * Dialog di conferma dell'area cliente.
 *
 * Serve tre punti che si comportano allo stesso modo (annullare un ordine, eliminare un
 * indirizzo, eliminare l'account) e che devono comportarsi allo stesso modo: stesso ordine
 * dei bottoni, stesso stato di caricamento, stessa gestione dell'errore. Il contenuto
 * aggiuntivo — un elenco di conseguenze, un campo password — arriva per proiezione.
 *
 * Non decide nulla: chiama `confirm` e la pagina esegue. Il bottone distruttivo **non**
 * riceve il focus all'apertura, così un Invio a vuoto non cancella niente.
 */
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  input,
  model,
  output,
} from '@angular/core';

import { UiButton, UiDialog } from '../../../shared/ui';

@Component({
  selector: 'app-confirm-dialog',
  imports: [UiButton, UiDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog
      [(open)]="open"
      [title]="title()"
      [description]="description()"
      [size]="size()"
      [dismissible]="!loading()"
      [closeOnBackdrop]="!loading()"
      [closeOnEscape]="!loading()"
    >
      <ng-content />

      @if (errorMessage(); as message) {
        <div
          class="mt-4 rounded-lg border border-danger/20 bg-danger-subtle px-3 py-2 text-sm text-danger"
          role="alert"
        >
          {{ message }}
        </div>
      }

      <div slot="footer" class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <ui-button variant="secondary" [disabled]="loading()" (click)="dismiss()">
          {{ cancelLabel() }}
        </ui-button>
        <ui-button
          [variant]="destructive() ? 'danger' : 'primary'"
          [loading]="loading()"
          [disabled]="confirmDisabled()"
          (click)="confirm.emit()"
        >
          {{ confirmLabel() }}
        </ui-button>
      </div>
    </ui-dialog>
  `,
})
export class ConfirmDialog {
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly confirmLabel = input('Conferma');
  readonly cancelLabel = input('Annulla');
  readonly destructive = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly confirmDisabled = input(false, { transform: booleanAttribute });
  readonly errorMessage = input<string | null>(null);
  readonly size = input<'sm' | 'md' | 'lg' | 'xl'>('sm');

  readonly confirm = output<void>();
  readonly cancelled = output<void>();

  protected dismiss(): void {
    this.open.set(false);
    this.cancelled.emit();
  }
}
