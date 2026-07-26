/**
 * Discount code.
 *
 * `COUPON_INVALID` is explicitly excluded from the automatic toast (see
 * `errorInterceptor`): the message belongs right under the field, where the code
 * was typed, and it says which code was refused — a generic «operazione non
 * possibile» would leave the customer guessing.
 */
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import type { CartCoupon } from '../../../core/api/models';
import { UiButton } from '../../../shared/ui/button';
import { UiInput } from '../../../shared/ui/input';

@Component({
  selector: 'app-coupon-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton, UiInput],
  host: { class: 'block' },
  template: `
    @if (coupon(); as applied) {
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="flex items-center gap-2 text-sm font-medium text-strong">
            <span
              class="rounded-md bg-success-subtle px-1.5 py-0.5 font-mono text-xs tracking-wide text-success uppercase"
            >
              {{ applied.code }}
            </span>
            applicato
          </p>
          <p class="mt-1 text-xs text-muted">{{ applied.label }}</p>
        </div>
        <ui-button variant="link" size="sm" [disabled]="busy()" (click)="removed.emit()">
          Rimuovi
        </ui-button>
      </div>
    } @else {
      <form class="flex items-start gap-2" (submit)="submit($event)">
        <div class="min-w-0 flex-1">
          <ui-input
            label="Codice sconto"
            labelHidden
            name="coupon"
            placeholder="Hai un codice?"
            autocomplete="off"
            [error]="serverError()"
            [disabled]="busy()"
            [(value)]="code"
          />
        </div>
        <ui-button
          type="submit"
          variant="secondary"
          [disabled]="code().trim().length === 0"
          [loading]="busy()"
        >
          Applica
        </ui-button>
      </form>
    }
  `,
})
export class CouponForm {
  readonly coupon = input<CartCoupon | null>(null);
  readonly busy = input(false);
  /** Message coming from the page after a `COUPON_INVALID`. */
  readonly serverError = input<string | null>(null);

  readonly applied = output<string>();
  readonly removed = output<void>();

  protected readonly code = signal('');

  protected submit(event: Event): void {
    event.preventDefault();
    const code = this.code().trim().toUpperCase();
    if (!code || this.busy()) return;
    this.applied.emit(code);
  }
}
