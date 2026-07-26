/**
 * Checkout progress indicator.
 *
 * It is a real navigation list, not decoration: a step already visited is a
 * button, so going back to fix the address is one click and never a browser
 * «indietro» that risks resubmitting anything.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { CHECKOUT_STEPS, CHECKOUT_STEP_LABELS, type CheckoutStep } from '../checkout.store';

interface StepView {
  readonly step: CheckoutStep;
  readonly label: string;
  readonly index: number;
  readonly state: 'done' | 'current' | 'todo';
  readonly reachable: boolean;
}

@Component({
  selector: 'app-checkout-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav aria-label="Fasi del checkout">
      <ol class="flex items-center gap-2 sm:gap-3">
        @for (view of views(); track view.step; let last = $last) {
          <li class="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              class="flex min-w-0 items-center gap-2 rounded-lg px-1 py-1 text-left focus-ring"
              [class.cursor-default]="!view.reachable || view.state === 'current'"
              [disabled]="!view.reachable"
              [attr.aria-current]="view.state === 'current' ? 'step' : null"
              (click)="goTo.emit(view.step)"
            >
              <span [class]="markClasses(view)" aria-hidden="true">
                @if (view.state === 'done') {
                  <svg
                    class="size-3.5"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="m3 8.5 3.5 3.5L13 5" />
                  </svg>
                } @else {
                  {{ view.index + 1 }}
                }
              </span>
              <span [class]="labelClasses(view)">{{ view.label }}</span>
            </button>

            @if (!last) {
              <span
                class="h-px min-w-4 flex-1"
                [class]="view.state === 'todo' ? 'bg-subtle' : 'bg-brand'"
                aria-hidden="true"
              ></span>
            }
          </li>
        }
      </ol>
    </nav>
  `,
})
export class CheckoutSteps {
  readonly current = input.required<CheckoutStep>();
  /** Steps already opened: only these can be jumped back to. */
  readonly reached = input<readonly CheckoutStep[]>([]);

  readonly goTo = output<CheckoutStep>();

  protected readonly views = computed<readonly StepView[]>(() => {
    const current = this.current();
    const reached = this.reached();
    const currentIndex = CHECKOUT_STEPS.indexOf(current);

    return CHECKOUT_STEPS.map((step, index) => ({
      step,
      label: CHECKOUT_STEP_LABELS[step],
      index,
      state: index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'todo',
      reachable: reached.includes(step) && step !== current,
    }));
  });

  protected markClasses(view: StepView): string {
    const base =
      'grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular';
    if (view.state === 'done') return `${base} border-brand bg-brand text-on-brand`;
    if (view.state === 'current') return `${base} border-brand bg-brand-subtle text-brand`;
    return `${base} border-subtle bg-surface-sunken text-muted`;
  }

  protected labelClasses(view: StepView): string {
    const base = 'truncate text-sm';
    if (view.state === 'current') return `${base} font-semibold text-strong`;
    if (view.state === 'done') return `${base} font-medium text-default`;
    return `${base} text-muted`;
  }
}
