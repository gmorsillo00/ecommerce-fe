import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface UiBreadcrumbItem {
  label: string;
  /** Rotta interna (`'/catalogo'` o `['/catalogo', slug]`). L'ultima voce non ne ha. */
  link?: string | unknown[];
}

/**
 * Percorso di navigazione. È un `nav` etichettato con una lista ordinata e
 * l'ultima voce marcata `aria-current="page"`: la struttura che i lettori di
 * schermo e i motori di ricerca si aspettano.
 *
 * ```html
 * <ui-breadcrumb
 *   [items]="[{ label: 'Home', link: '/' }, { label: 'Sedute', link: '/catalogo/sedute' }, { label: 'Poltrona Alba' }]"
 * />
 * ```
 */
@Component({
  selector: 'ui-breadcrumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  host: { class: 'block' },
  template: `
    <nav aria-label="Percorso di navigazione">
      <ol class="flex flex-wrap items-center gap-1 text-xs text-muted">
        @for (item of items(); track $index; let last = $last) {
          <li class="flex items-center gap-1">
            @if (item.link && !last) {
              <a
                [routerLink]="item.link"
                class="rounded-sm py-1 transition-colors duration-150 hover:text-strong focus-ring motion-reduce:transition-none"
              >
                {{ item.label }}
              </a>
            } @else {
              <span
                [class]="last ? 'py-1 font-medium text-strong' : 'py-1'"
                [attr.aria-current]="last ? 'page' : null"
              >
                {{ item.label }}
              </span>
            }

            @if (!last) {
              <svg
                class="size-3 shrink-0 text-subtle"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m4.5 2.5 3 3.5-3 3.5" />
              </svg>
            }
          </li>
        }
      </ol>
    </nav>
  `,
})
export class UiBreadcrumb {
  readonly items = input<readonly UiBreadcrumbItem[]>([]);
}
