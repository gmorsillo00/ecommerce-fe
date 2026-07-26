/**
 * Modalità di rendering per rotta.
 *
 * Il catalogo dipende dal database, quindi **niente prerender**: si rende a ogni richiesta
 * (`RenderMode.Server`). È ciò che produce HTML indicizzabile con prezzi e disponibilità
 * reali — il motivo per cui l'SSR è attivo.
 * Le aree private non hanno valore SEO e l'SSR aggiungerebbe solo latenza: `RenderMode.Client`.
 */
import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: 'account/**', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'checkout', renderMode: RenderMode.Client },
  { path: 'ordine-confermato/**', renderMode: RenderMode.Client },
  { path: 'carrello', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
