/**
 * Guscio dell'applicazione: testata, contenuto di rotta, piè di pagina, pannello carrello,
 * notifiche.
 *
 * Tutto ciò che serve il DOM o la persistenza sta dentro `afterNextRender`: durante l'SSR
 * quel blocco non gira, quindi il rendering server non tocca `localStorage` e non tenta di
 * ricostruire una sessione che sul server non esiste.
 *
 * Nessun `styleUrl`: il tema è interamente in `src/styles.css` (Tailwind 4 + token
 * semantici), così non c'è un secondo posto dove cercare un colore.
 */
import { ChangeDetectionStrategy, Component, afterNextRender, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { CartDrawer } from './core/layout/cart-drawer';
import { Footer } from './core/layout/footer';
import { Header } from './core/layout/header';
import { AuthStore } from './core/state/auth.store';
import { CartStore } from './core/state/cart.store';
import { ThemeStore } from './core/state/theme.store';
import { UiToastHost } from './shared/ui/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Footer, CartDrawer, UiToastHost],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col bg-surface text-default' },
})
export class App {
  private readonly cart = inject(CartStore);
  private readonly auth = inject(AuthStore);

  constructor() {
    // Istanziare lo store del tema è ciò che applica la classe `dark` al documento.
    inject(ThemeStore);

    afterNextRender(() => {
      // Carrello: si **ricarica** se un token è già salvato, non si crea. Un carrello per
      // ogni visita sarebbe rumore nel database e nelle statistiche di conversione.
      this.cart.hydrate();
      // Sessione: i dati sono già stati letti da `localStorage`; qui si verifica col backend
      // che il token sia ancora valido (e si aggiornano nome e ruolo se sono cambiati).
      this.auth.loadMe().subscribe();
    });
  }
}
