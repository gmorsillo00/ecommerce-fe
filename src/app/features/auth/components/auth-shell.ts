/**
 * Guscio a due colonne delle pagine di accesso e registrazione.
 *
 * A sinistra il form (colonna stretta, leggibile, centrata verticalmente), a destra un
 * pannello editoriale sul fondo del marchio. Il pannello è `hidden lg:flex`: sotto i 1024px
 * scompare del tutto invece di comprimersi, perché su un telefono l'unica cosa che serve è
 * il form. Non contiene informazioni essenziali, quindi nasconderlo non toglie nulla.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface AuthHighlight {
  readonly title: string;
  readonly body: string;
}

@Component({
  selector: 'app-auth-shell',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="grid min-h-[calc(100dvh-8rem)] lg:grid-cols-2">
      <!-- Colonna del form -->
      <section class="flex items-center justify-center px-4 py-10 sm:px-8 lg:px-12">
        <div class="w-full max-w-md">
          <p class="text-xs font-semibold tracking-widest text-muted uppercase">{{ eyebrow() }}</p>
          <h1 class="mt-2 text-3xl tracking-tight sm:text-4xl">{{ heading() }}</h1>
          @if (subheading()) {
            <p class="mt-3 text-sm text-muted">{{ subheading() }}</p>
          }

          <div class="mt-8">
            <ng-content />
          </div>
        </div>
      </section>

      <!-- Pannello editoriale -->
      <aside
        class="relative hidden overflow-hidden bg-brand px-12 py-16 text-on-brand lg:flex lg:flex-col lg:justify-center"
      >
        <!-- Cerchi decorativi: opacità sul colore del testo, nessun colore nuovo -->
        <span
          class="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-on-brand/10"
          aria-hidden="true"
        ></span>
        <span
          class="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-on-brand/5"
          aria-hidden="true"
        ></span>

        <div class="relative max-w-md">
          <p class="text-xs font-semibold tracking-widest uppercase opacity-70">
            {{ panelEyebrow() }}
          </p>
          <p class="mt-4 text-3xl leading-tight font-semibold tracking-tight text-on-brand">
            {{ panelHeading() }}
          </p>
          @if (panelBody()) {
            <p class="mt-4 text-sm leading-relaxed opacity-80">{{ panelBody() }}</p>
          }

          @if (highlights().length) {
            <ul class="mt-10 space-y-6 border-t border-on-brand/20 pt-8">
              @for (item of highlights(); track item.title) {
                <li class="flex gap-3">
                  <span
                    class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-on-brand/15"
                    aria-hidden="true"
                  >
                    <svg
                      class="size-3.5"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.9"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                  </span>
                  <div>
                    <p class="text-sm font-semibold text-on-brand">{{ item.title }}</p>
                    <p class="mt-0.5 text-sm opacity-75">{{ item.body }}</p>
                  </div>
                </li>
              }
            </ul>
          }

          <a
            routerLink="/catalogo"
            class="mt-10 inline-flex items-center gap-2 rounded-lg border border-on-brand/30 px-4 py-2 text-sm font-medium text-on-brand transition-colors duration-150 hover:bg-on-brand/10 focus-ring-inverse motion-reduce:transition-none"
          >
            Intanto guarda il catalogo
            <svg
              class="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 8h10M9 4l4 4-4 4" />
            </svg>
          </a>
        </div>
      </aside>
    </div>
  `,
})
export class AuthShell {
  readonly eyebrow = input('Area clienti');
  readonly heading = input.required<string>();
  readonly subheading = input<string | null>(null);

  readonly panelEyebrow = input('Aurelia');
  readonly panelHeading = input.required<string>();
  readonly panelBody = input<string | null>(null);
  readonly highlights = input<readonly AuthHighlight[]>([]);
}
