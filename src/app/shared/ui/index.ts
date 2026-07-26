/**
 * Design system di Aurelia — punto di importazione unico.
 *
 * ```ts
 * import { UiButton, UiCard, UiPrice } from '../../shared/ui';
 * ```
 *
 * Regole d'uso per le feature
 * ---------------------------
 * - Solo token semantici: `bg-surface`, `bg-surface-raised`, `bg-surface-sunken`,
 *   `text-strong`, `text-default`, `text-muted`, `border-subtle` (hairline),
 *   `border-input` (bordo dei controlli, contrasto >= 3:1), `bg-brand`,
 *   `text-on-brand`, `bg-{success|warning|danger|info}` e le varianti `-subtle`.
 *   Vietati i colori grezzi: nessun valore arbitrario di colore e nessuna palette
 *   di default di Tailwind (niente `text-gray-*`, `bg-slate-*`, `bg-white`).
 *   Nota: i nomi di classe scritti nei commenti finiscono nello scanner di
 *   Tailwind, quindi qui si citano solo con l'asterisco.
 * - Attenzione: nel namespace dei colori di Tailwind `text-strong` e
 *   `border-strong` sono lo stesso token (l'inchiostro del testo). Per il bordo
 *   di un controllo si usa `border-input`; `border-strong` è un bordo di enfasi.
 * - Utility di sistema: `container-page` (larghezza di pagina), `focus-ring`,
 *   `no-scrollbar`, `no-spinner`, `touch-target`.
 * - Ogni componente è standalone e OnPush: si importa direttamente nel
 *   componente che lo usa.
 */

export { UiAvatar } from './avatar';
export { UiBadge } from './badge';
export { UiBreadcrumb, type UiBreadcrumbItem } from './breadcrumb';
export { UiButton, type UiButtonVariant } from './button';
export { UiCard } from './card';
export { UiCheckbox } from './checkbox';
export { UiDialog } from './dialog';
export { UiDrawer, type UiDrawerSide } from './drawer';
export { UiEmptyState } from './empty-state';
export { UiField, UI_CONTROL_SIZE, uiControlClasses, uiDescribedBy } from './field';
export { UiInput } from './input';
export { UiOverlayBase, UiScrollLock, uiFocusable, uiTrapTab } from './overlay';
export { UiPagination } from './pagination';
export { UiPrice } from './price';
export { UiQuantityStepper } from './quantity-stepper';
export { UiRadioGroup, type UiRadioOption } from './radio-group';
export { UiRating } from './rating';
export { UiSelect, type UiSelectOption } from './select';
export { UiSkeleton, type UiSkeletonVariant } from './skeleton';
export { UiSpinner } from './spinner';
export { UiStatCard } from './stat-card';
export { UiTable, type UiTableColumn, type UiTableSort } from './table';
export { UiTabs, type UiTab } from './tabs';
export { UiTextarea } from './textarea';
export { UiToast, UiToastHost, type UiToastTone } from './toast';
export {
  cx,
  uiCurrencyFormatter,
  uiFormatCents,
  uiFormatDelta,
  uiId,
  type UiSize,
  type UiTone,
} from './types';
