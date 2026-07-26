/**
 * Tipi del contratto HTTP v1 — traduzione **fedele** di `docs/API_CONTRACT.md`.
 *
 * Regole rispettate alla lettera:
 * - i nomi dei campi sono identici al JSON, in **snake_case**: nessuna conversione di case
 *   in nessun punto del client (un mapper camelCase è solo un posto in più dove sbagliare);
 * - il denaro è un **intero in centesimi** e il nome del campo finisce in `_cents`;
 * - le date sono stringhe ISO-8601 UTC (`2026-07-25T09:12:00Z`), non `Date`: si convertono
 *   solo al momento della formattazione (`core/utils/date.ts`);
 * - le aliquote IVA sono interi in **basis point** (`2200` = 22%).
 *
 * Questo file contiene **solo tipi**: nessun import a runtime, nessuna logica.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Alias di dominio
// ─────────────────────────────────────────────────────────────────────────────

/** UUID come stringa: il client non lo interpreta mai. */
export type Uuid = string;

/** Data-ora ISO-8601 UTC con `Z`. */
export type IsoDateTime = string;

/** Data ISO senza ora (`2026-07-25`), usata nei filtri `from`/`to`. */
export type IsoDate = string;

/** Codice valuta ISO-4217. Il negozio ne usa uno, il tipo resta aperto. */
export type CurrencyCode = string;

// ─────────────────────────────────────────────────────────────────────────────
// Errori
// ─────────────────────────────────────────────────────────────────────────────

/** Codici d'errore stabili del contratto (§ Errori). */
export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'ILLEGAL_TRANSITION'
  | 'OUT_OF_STOCK'
  | 'CART_EMPTY'
  | 'COUPON_INVALID'
  | 'PAYMENT_FAILED'
  | 'EMAIL_ALREADY_USED'
  | 'INVALID_CREDENTIALS'
  | 'RATE_LIMITED'
  | 'TRACKING_REQUIRED'
  | 'INTERNAL_ERROR';

/**
 * Corpo di **ogni** risposta 4xx/5xx. `code` è tipizzato come union aperta perché il
 * backend può introdurre un codice nuovo senza che il client vada in errore di compilazione.
 */
export interface ApiError {
  error: {
    code: ApiErrorCode | (string & {});
    message: string;
    details?: unknown;
  };
}

/** Forma dei `details` per `VALIDATION_ERROR`. */
export interface ValidationDetails {
  fields?: Record<string, string[] | string>;
}

/** Forma dei `details` per `OUT_OF_STOCK`. */
export interface OutOfStockDetails {
  variant_id?: Uuid;
  available?: number;
  requested?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Involucri generici
// ─────────────────────────────────────────────────────────────────────────────

/** Paginazione uniforme (§ Paginazione). */
export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
  pages: number;
}

/** Risposte non paginate che restano comunque incapsulate in `items`. */
export interface ItemsResponse<T> {
  items: T[];
}

/** Parametri di paginazione accettati da tutte le liste. */
export interface PaginationQuery {
  page?: number;
  size?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Sistema
// ─────────────────────────────────────────────────────────────────────────────

export interface HealthResponse {
  status: string;
  db: string;
  version: string;
}

/** `GET /api/v1/store/settings` */
export interface StoreSettings {
  store_name: string;
  currency: CurrencyCode;
  shipping_flat_cents: number;
  free_shipping_threshold_cents: number;
  default_tax_rate_bp: number;
  support_email: string;
  /**
   * Presente nel DTO del backend (`StoreSettingsResponse`) ma non nell'esempio del
   * contratto: opzionale per non rompere né l'uno né l'altro.
   */
  shipping_express_cents?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Catalogo
// ─────────────────────────────────────────────────────────────────────────────

/** Nodo dell'albero categorie (lista piatta + `parent_id`). */
export interface Category {
  id: Uuid;
  slug: string;
  name: string;
  description: string | null;
  image_url: string | null;
  parent_id: Uuid | null;
  position: number;
  product_count: number;
}

/** Riferimento ridotto alla categoria, incorporato nei prodotti. */
export interface CategoryRef {
  id: Uuid;
  slug: string;
  name: string;
}

export type ProductSort =
  | 'relevance'
  | 'newest'
  | 'price_asc'
  | 'price_desc'
  | 'name_asc'
  | 'best_selling';

/** Query di `GET /api/v1/products`. */
export interface ProductListQuery extends PaginationQuery {
  q?: string;
  /** Slug della categoria, non l'id. */
  category?: string;
  min_price_cents?: number;
  max_price_cents?: number;
  sort?: ProductSort;
  featured?: boolean;
  in_stock?: boolean;
}

export interface ProductListItem {
  id: Uuid;
  slug: string;
  name: string;
  subtitle: string | null;
  brand: string | null;
  category: CategoryRef | null;
  image_url: string | null;
  image_alt: string | null;
  /** Prezzo minimo tra le varianti attive. */
  price_cents: number;
  /** Prezzo di listino da barrare, se più alto. */
  compare_at_cents: number | null;
  currency: CurrencyCode;
  in_stock: boolean;
  available_qty: number;
  is_featured: boolean;
  /** 0..5 con un decimale. */
  rating_avg: number;
  rating_count: number;
  variant_count: number;
  created_at: IsoDateTime;
}

export interface ProductImage {
  id: Uuid;
  url: string;
  alt: string | null;
  position: number;
  is_primary: boolean;
}

export interface ProductOptionValue {
  id: Uuid;
  value: string;
  position: number;
  hex_color: string | null;
}

export interface ProductOption {
  id: Uuid;
  name: string;
  position: number;
  values: ProductOptionValue[];
}

export interface Variant {
  id: Uuid;
  sku: string;
  /** Es. `M / Nero`. */
  name: string;
  price_cents: number;
  compare_at_cents: number | null;
  currency: CurrencyCode;
  available_qty: number;
  in_stock: boolean;
  is_low_stock: boolean;
  /** Combinazione di valori d'opzione che identifica la variante nella UI. */
  option_value_ids: Uuid[];
  image_url: string | null;
  weight_grams: number | null;
  is_active: boolean;
}

export interface ProductDetail extends ProductListItem {
  description: string | null;
  /** Specifiche tecniche: coppie chiave/valore già pronte per la tabella. */
  attributes: Record<string, string>;
  tax_rate_bp: number;
  images: ProductImage[];
  options: ProductOption[];
  variants: Variant[];
  /** Massimo 4, stessa categoria. */
  related: ProductListItem[];
}

/** `GET /api/v1/search/suggest?q=` — massimo 5 prodotti e 3 categorie. */
export interface SuggestResponse {
  products: Array<{
    slug: string;
    name: string;
    image_url: string | null;
    price_cents: number;
  }>;
  categories: Array<{
    slug: string;
    name: string;
  }>;
}

export interface Review {
  id: Uuid;
  /** 1..5 */
  rating: number;
  title: string | null;
  body: string;
  author_name: string;
  created_at: IsoDateTime;
}

export interface ReviewInput {
  /** 1..5 */
  rating: number;
  title?: string;
  body: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Autenticazione
// ─────────────────────────────────────────────────────────────────────────────

export type UserRole = 'customer' | 'admin';

export interface UserPublic {
  id: Uuid;
  email: string;
  full_name: string;
  role: UserRole;
  created_at: IsoDateTime;
}

export interface AuthResponse {
  access_token: string;
  token_type: 'bearer' | (string & {});
  /** Durata dell'access token in secondi (900 nel contratto). */
  expires_in: number;
  /** Presente anche come cookie HttpOnly. */
  refresh_token: string;
  user: UserPublic;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  /** Minimo 8 caratteri, almeno una lettera e una cifra. */
  password: string;
  full_name: string;
}

/** Se omesso, il backend usa il cookie `refresh_token`. */
export interface RefreshInput {
  refresh_token?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Carrello
// ─────────────────────────────────────────────────────────────────────────────

export type CouponKind = 'percent' | 'fixed' | 'free_shipping';

export interface CartCoupon {
  code: string;
  kind: CouponKind;
  label: string;
}

export interface CartItem {
  id: Uuid;
  variant_id: Uuid;
  product_id: Uuid;
  product_slug: string;
  product_name: string;
  variant_name: string;
  sku: string;
  image_url: string | null;
  unit_price_cents: number;
  qty: number;
  line_total_cents: number;
  /** Disponibilità attuale: se scende sotto `qty` va avvisato l'utente. */
  available_qty: number;
  tax_rate_bp: number;
}

/** Totali del carrello e dell'ordine (§ 9 per le formule). */
export interface CartTotals {
  /** Σ `line_total_cents`, IVA inclusa. */
  subtotal_cents: number;
  /** Sempre ≥ 0. */
  discount_cents: number;
  shipping_cents: number;
  /** IVA scorporata dal totale, informativa. */
  tax_cents: number;
  /** `subtotal - discount + shipping`. */
  total_cents: number;
  currency: CurrencyCode;
  /** Quanto manca alla spedizione gratuita: 0 se già gratuita. */
  free_shipping_missing_cents: number;
}

export interface Cart {
  /** Da inviare come header `X-Cart-Token` su tutte le chiamate a `/cart` e `/checkout`. */
  token: string;
  currency: CurrencyCode;
  items: CartItem[];
  coupon: CartCoupon | null;
  totals: CartTotals;
  /** Somma delle quantità, non il numero di righe. */
  item_count: number;
  updated_at: IsoDateTime;
}

export interface AddCartItemInput {
  variant_id: Uuid;
  /** 1..99 */
  qty: number;
}

export interface UpdateCartItemInput {
  /** 0..99 — `0` rimuove la riga. */
  qty: number;
}

export interface CouponInput {
  code: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Indirizzi, checkout e pagamenti
// ─────────────────────────────────────────────────────────────────────────────

export interface AddressInput {
  first_name: string;
  last_name: string;
  company?: string | null;
  line1: string;
  line2?: string | null;
  city: string;
  /** Sigla di due lettere (`MI`). */
  province: string;
  postal_code: string;
  /** ISO-3166 alpha-2. */
  country_code: string;
  phone?: string | null;
}

export interface Address extends AddressInput {
  id: Uuid;
  is_default_shipping: boolean;
  is_default_billing: boolean;
  created_at: IsoDateTime | null;
}

export type ShippingMethod = 'standard' | 'express';

export interface ShippingOption {
  code: ShippingMethod | (string & {});
  label: string;
  price_cents: number;
  eta_days: number;
}

export interface CheckoutQuoteInput {
  shipping_address: AddressInput;
  shipping_method?: ShippingMethod;
}

export interface CheckoutQuoteResponse {
  totals: CartTotals;
  shipping_options: ShippingOption[];
}

export interface CheckoutInput {
  /** Può essere omessa se l'utente è autenticato. */
  email?: string;
  shipping_address: AddressInput;
  /** `null` ⇒ uguale alla spedizione. */
  billing_address: AddressInput | null;
  shipping_method: ShippingMethod;
  customer_note?: string | null;
  create_account?: boolean;
}

export type PaymentStatus =
  | 'requires_payment'
  | 'requires_action'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'canceled'
  | 'refunded'
  | 'partially_refunded';

export interface PaymentNextAction {
  type: string;
  url: string;
}

/** Blocco `payment` restituito dal checkout. */
export interface PaymentIntent {
  payment_id: Uuid;
  status: PaymentStatus;
  amount_cents: number;
  client_token: string;
  next_action: PaymentNextAction | null;
}

export interface CheckoutResponse {
  order: OrderDetail;
  payment: PaymentIntent;
}

export interface ConfirmPaymentInput {
  card_number: string;
  exp_month: number;
  exp_year: number;
  cvc: string;
  holder_name: string;
}

export interface ConfirmPaymentResponse {
  payment_id: Uuid;
  status: PaymentStatus;
  order_number: string;
  order_status: OrderStatus;
  next_action: PaymentNextAction | null;
  failure_code: string | null;
  failure_message: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Ordini
// ─────────────────────────────────────────────────────────────────────────────

export type OrderStatus =
  | 'pending_payment'
  | 'payment_failed'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'partially_refunded'
  | 'refunded';

export type ActorType = 'system' | 'customer' | 'admin' | 'webhook';

export interface OrderListItem {
  number: string;
  status: OrderStatus;
  total_cents: number;
  currency: CurrencyCode;
  item_count: number;
  placed_at: IsoDateTime;
  first_item_image_url: string | null;
  first_item_name: string;
}

/** Riga d'ordine: dati **congelati** al momento del checkout. */
export interface OrderItem {
  id: Uuid;
  product_slug: string | null;
  product_name: string;
  variant_name: string;
  sku: string;
  image_url: string | null;
  unit_price_cents: number;
  qty: number;
  tax_rate_bp: number;
  line_total_cents: number;
}

export interface OrderPayment {
  status: PaymentStatus;
  method: string | null;
  card_brand: string | null;
  card_last4: string | null;
}

export interface OrderEvent {
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_type: ActorType;
  message: string | null;
  created_at: IsoDateTime;
}

export interface OrderDetail {
  number: string;
  status: OrderStatus;
  currency: CurrencyCode;
  email: string;
  subtotal_cents: number;
  discount_cents: number;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  refunded_total_cents: number;
  coupon_code: string | null;
  shipping_method: ShippingMethod | (string & {});
  tracking_number: string | null;
  carrier: string | null;
  shipping_address: Address;
  billing_address: Address;
  customer_note: string | null;
  items: OrderItem[];
  payment: OrderPayment | null;
  events: OrderEvent[];
  placed_at: IsoDateTime;
  paid_at: IsoDateTime | null;
  shipped_at: IsoDateTime | null;
  delivered_at: IsoDateTime | null;
  cancelled_at: IsoDateTime | null;
  can_cancel: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Profilo
// ─────────────────────────────────────────────────────────────────────────────

export interface ProfileResponse extends UserPublic {
  orders_count: number;
  total_spent_cents: number;
  default_shipping_address_id: Uuid | null;
}

export interface UpdateProfileInput {
  full_name?: string;
  email?: string;
}

export interface ChangePasswordInput {
  current_password: string;
  new_password: string;
}

export interface AddressCreateInput extends AddressInput {
  is_default_shipping?: boolean;
  is_default_billing?: boolean;
}

/** Aggiornamento parziale: tutti i campi opzionali. */
export type AddressUpdateInput = Partial<AddressCreateInput>;

export interface DeleteAccountInput {
  password: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. Admin
// ─────────────────────────────────────────────────────────────────────────────

export type Granularity = 'hour' | 'day' | 'month';

/** Intervallo temporale dei filtri admin: `to` è **escluso**, fuso `Europe/Rome`. */
export interface DateRangeQuery {
  from?: IsoDate;
  to?: IsoDate;
}

export interface AdminPeriod {
  from: IsoDate;
  to: IsoDate;
  granularity: Granularity;
}

/** `*_delta_pct`: variazione sul periodo precedente, `null` se il precedente è 0. */
export interface AdminOverview {
  period: AdminPeriod;
  currency: CurrencyCode;
  gross_revenue_cents: number;
  gross_revenue_delta_pct: number | null;
  net_revenue_cents: number;
  orders_count: number;
  orders_count_delta_pct: number | null;
  aov_cents: number;
  aov_delta_pct: number | null;
  items_sold: number;
  items_sold_delta_pct: number | null;
  pending_orders: number;
  to_ship_orders: number;
  refunds_cents: number;
  new_customers: number;
  returning_customers: number;
  conversion_rate_pct: number;
  low_stock_count: number;
}

export interface RevenuePoint {
  /** `2026-07-01` per `day`, con ora per `hour`, `2026-07` per `month`. */
  bucket: string;
  revenue_cents: number;
  orders_count: number;
}

/** Serie senza buchi: i bucket vuoti arrivano a 0. */
export interface RevenueSeriesResponse {
  granularity: Granularity;
  points: RevenuePoint[];
}

export type TopProductsBy = 'revenue' | 'qty';

export interface TopProduct {
  product_id: Uuid;
  slug: string;
  name: string;
  image_url: string | null;
  qty: number;
  revenue_cents: number;
}

export interface OrderStatusBucket {
  status: OrderStatus;
  count: number;
  total_cents: number;
}

export interface AdminTopCustomer {
  user_id: Uuid;
  full_name: string;
  email: string;
  orders_count: number;
  total_spent_cents: number;
}

export interface AdminCustomersStats {
  new_customers: number;
  returning_customers: number;
  avg_ltv_cents: number;
  top: AdminTopCustomer[];
}

export type AdminOrderSort = 'newest' | 'oldest' | 'total_desc' | 'total_asc';

export interface AdminOrdersQuery extends PaginationQuery, DateRangeQuery {
  status?: OrderStatus;
  /** Numero ordine, email o nome. */
  q?: string;
  sort?: AdminOrderSort;
}

export interface AdminOrderListItem {
  number: string;
  status: OrderStatus;
  customer_name: string;
  customer_email: string;
  item_count: number;
  total_cents: number;
  currency: CurrencyCode;
  payment_status: PaymentStatus | null;
  placed_at: IsoDateTime;
}

export interface AdminOrderDetail extends OrderDetail {
  internal_note: string | null;
  customer: UserPublic | null;
}

export interface AdminTransitionInput {
  to_status: OrderStatus;
  tracking_number?: string;
  carrier?: string;
  message?: string;
}

export interface AdminRefundInput {
  /** Omesso ⇒ rimborso totale. */
  amount_cents?: number;
  reason: string;
}

export interface AdminProductsQuery extends PaginationQuery {
  q?: string;
  /** Slug della categoria. */
  category?: string;
  is_active?: boolean;
}

export interface AdminProductListItem {
  id: Uuid;
  slug: string;
  name: string;
  category_name: string | null;
  image_url: string | null;
  price_cents: number;
  variant_count: number;
  total_stock: number;
  is_active: boolean;
  updated_at: IsoDateTime;
}

/**
 * Corpo di `POST/PATCH /api/v1/admin/products`. Il contratto non ne fissa i campi:
 * questa è la forma minima concordata lato UI (tutto opzionale in PATCH).
 */
export interface AdminProductInput {
  name?: string;
  slug?: string;
  subtitle?: string | null;
  brand?: string | null;
  description?: string | null;
  category_id?: Uuid | null;
  tax_rate_bp?: number;
  is_active?: boolean;
  is_featured?: boolean;
  attributes?: Record<string, string>;
}

export interface VariantStockInput {
  stock_on_hand: number;
}

export interface LowStockItem {
  variant_id: Uuid;
  sku: string;
  product_name: string;
  variant_name: string;
  available_qty: number;
  low_stock_threshold: number;
}

export interface AdminCustomerListItem {
  id: Uuid;
  full_name: string;
  email: string;
  orders_count: number;
  total_spent_cents: number;
  created_at: IsoDateTime;
  last_order_at: IsoDateTime | null;
}

export interface AdminCustomerDetail {
  user: UserPublic;
  orders_count: number;
  total_spent_cents: number;
  addresses: Address[];
  recent_orders: OrderListItem[];
}
