/**
 * Rotte dell'applicazione. File di **cablaggio**: gli agent di feature non lo modificano,
 * segnalano invece la rotta che serve (vedi CLAUDE.md).
 *
 * URL in italiano: fanno parte dell'esperienza di un negozio italiano e della SEO.
 * Ogni pagina è caricata in lazy con `loadComponent`, così il bundle iniziale resta piccolo.
 */
import { Routes } from '@angular/router';

import { adminGuard, authGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/catalog/pages/home.page').then((m) => m.HomePage),
    title: 'Aurelia — Borse in pelle, fatte per durare',
  },
  {
    path: 'catalogo',
    loadComponent: () => import('./features/catalog/pages/catalog.page').then((m) => m.CatalogPage),
    title: 'Catalogo — Aurelia',
  },
  {
    path: 'catalogo/:categorySlug',
    loadComponent: () => import('./features/catalog/pages/catalog.page').then((m) => m.CatalogPage),
  },
  {
    path: 'prodotto/:slug',
    loadComponent: () => import('./features/catalog/pages/product.page').then((m) => m.ProductPage),
  },
  {
    path: 'carrello',
    loadComponent: () => import('./features/cart/pages/cart.page').then((m) => m.CartPage),
    title: 'Il tuo carrello — Aurelia',
  },
  {
    path: 'checkout',
    loadComponent: () => import('./features/checkout/pages/checkout.page').then((m) => m.CheckoutPage),
    title: 'Checkout — Aurelia',
  },
  {
    path: 'ordine-confermato/:number',
    loadComponent: () =>
      import('./features/checkout/pages/order-confirmation.page').then((m) => m.OrderConfirmationPage),
    title: 'Ordine confermato — Aurelia',
  },
  {
    path: 'accedi',
    loadComponent: () => import('./features/auth/pages/login.page').then((m) => m.LoginPage),
    title: 'Accedi — Aurelia',
  },
  {
    path: 'registrati',
    loadComponent: () => import('./features/auth/pages/register.page').then((m) => m.RegisterPage),
    title: 'Crea un account — Aurelia',
  },
  {
    path: 'account',
    canActivate: [authGuard],
    loadComponent: () => import('./features/account/pages/account.layout').then((m) => m.AccountLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'profilo' },
      {
        path: 'profilo',
        loadComponent: () => import('./features/account/pages/profile.page').then((m) => m.ProfilePage),
        title: 'Il mio profilo — Aurelia',
      },
      {
        path: 'ordini',
        loadComponent: () => import('./features/account/pages/orders.page').then((m) => m.OrdersPage),
        title: 'I miei ordini — Aurelia',
      },
      {
        path: 'ordini/:number',
        loadComponent: () =>
          import('./features/account/pages/order-detail.page').then((m) => m.OrderDetailPage),
      },
      {
        path: 'indirizzi',
        loadComponent: () => import('./features/account/pages/addresses.page').then((m) => m.AddressesPage),
        title: 'I miei indirizzi — Aurelia',
      },
    ],
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/pages/admin.layout').then((m) => m.AdminLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/admin/pages/dashboard.page').then((m) => m.DashboardPage),
        title: 'Dashboard — Amministrazione',
      },
      {
        path: 'ordini',
        loadComponent: () =>
          import('./features/admin/pages/admin-orders.page').then((m) => m.AdminOrdersPage),
        title: 'Ordini — Amministrazione',
      },
      {
        path: 'ordini/:number',
        loadComponent: () =>
          import('./features/admin/pages/admin-order-detail.page').then((m) => m.AdminOrderDetailPage),
      },
      {
        path: 'prodotti',
        loadComponent: () =>
          import('./features/admin/pages/admin-products.page').then((m) => m.AdminProductsPage),
        title: 'Prodotti — Amministrazione',
      },
      {
        path: 'clienti',
        loadComponent: () =>
          import('./features/admin/pages/admin-customers.page').then((m) => m.AdminCustomersPage),
        title: 'Clienti — Amministrazione',
      },
    ],
  },
  {
    path: '**',
    loadComponent: () => import('./core/pages/not-found.page').then((m) => m.NotFoundPage),
    title: 'Pagina non trovata — Aurelia',
  },
];
