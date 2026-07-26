/**
 * Etichette italiane per i valori enumerati del contratto.
 *
 * Stanno qui e non nei componenti perché lo stesso stato d'ordine compare nell'area
 * cliente, nell'admin e nelle email: una sola traduzione, un solo posto da correggere.
 */
import type {
  ActorType,
  OrderStatus,
  PaymentStatus,
  ProductSort,
  ShippingMethod,
} from '../api/models';

/** Tono grafico associato a uno stato: lo usano badge e pallini di stato. */
export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'In attesa di pagamento',
  payment_failed: 'Pagamento rifiutato',
  paid: 'Pagato',
  processing: 'In preparazione',
  shipped: 'Spedito',
  delivered: 'Consegnato',
  cancelled: 'Annullato',
  partially_refunded: 'Rimborsato in parte',
  refunded: 'Rimborsato',
};

export const ORDER_STATUS_TONES: Record<OrderStatus, StatusTone> = {
  pending_payment: 'warning',
  payment_failed: 'danger',
  paid: 'success',
  processing: 'info',
  shipped: 'info',
  delivered: 'success',
  cancelled: 'neutral',
  partially_refunded: 'warning',
  refunded: 'neutral',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  requires_payment: 'Da pagare',
  requires_action: 'Richiede conferma',
  processing: 'In elaborazione',
  succeeded: 'Riuscito',
  failed: 'Rifiutato',
  canceled: 'Annullato',
  refunded: 'Rimborsato',
  partially_refunded: 'Rimborsato in parte',
};

export const SHIPPING_METHOD_LABELS: Record<ShippingMethod, string> = {
  standard: 'Spedizione standard',
  express: 'Spedizione espressa',
};

export const ACTOR_TYPE_LABELS: Record<ActorType, string> = {
  system: 'Sistema',
  customer: 'Cliente',
  admin: 'Operatore',
  webhook: 'Pagamento',
};

export const PRODUCT_SORT_LABELS: Record<ProductSort, string> = {
  relevance: 'Più pertinenti',
  newest: 'Novità',
  price_asc: 'Prezzo crescente',
  price_desc: 'Prezzo decrescente',
  name_asc: 'Nome A→Z',
  best_selling: 'Più venduti',
};

/** Ordine in cui presentare le opzioni di ordinamento nel select del catalogo. */
export const PRODUCT_SORT_ORDER: readonly ProductSort[] = [
  'relevance',
  'newest',
  'best_selling',
  'price_asc',
  'price_desc',
  'name_asc',
];

/** Ordine “di vita” degli stati: utile per timeline e filtri admin. */
export const ORDER_STATUS_ORDER: readonly OrderStatus[] = [
  'pending_payment',
  'payment_failed',
  'paid',
  'processing',
  'shipped',
  'delivered',
  'partially_refunded',
  'refunded',
  'cancelled',
];

/** Etichetta di uno stato, robusta anche se il backend introduce un valore nuovo. */
export function orderStatusLabel(status: OrderStatus | string): string {
  return (ORDER_STATUS_LABELS as Record<string, string | undefined>)[status] ?? status;
}

export function orderStatusTone(status: OrderStatus | string): StatusTone {
  return (ORDER_STATUS_TONES as Record<string, StatusTone | undefined>)[status] ?? 'neutral';
}

export function paymentStatusLabel(status: PaymentStatus | string): string {
  return (PAYMENT_STATUS_LABELS as Record<string, string | undefined>)[status] ?? status;
}

export function shippingMethodLabel(method: ShippingMethod | string): string {
  return (SHIPPING_METHOD_LABELS as Record<string, string | undefined>)[method] ?? method;
}

/** Plurale italiano semplice: `pluralize(1, 'articolo', 'articoli')`. */
export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}
