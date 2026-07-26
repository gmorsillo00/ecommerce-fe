/**
 * Stato dell'area cliente: il profilo con i suoi contatori (`GET /api/v1/profile`).
 *
 * Vive in uno store e non nella pagina perché due componenti ne hanno bisogno insieme:
 * `AccountLayout` per l'intestazione (nome, numero di ordini, totale speso) e `ProfilePage`
 * per il form. Quando il profilo viene modificato, la pagina chiama `apply()` e
 * l'intestazione si aggiorna senza una seconda chiamata di rete.
 *
 * `load()` è idempotente: navigare fra le sottopagine dell'area cliente non rifà la
 * richiesta. `reload()` la forza (dopo un ordine annullato i contatori cambiano).
 */
import { Injectable, computed, inject, signal } from '@angular/core';

import { ProfileApi } from '../../../core/api/profile.service';
import type { ProfileResponse, UserPublic } from '../../../core/api/models';
import { toApiError, type ApiErrorInfo } from '../../../core/utils';

@Injectable({ providedIn: 'root' })
export class AccountStore {
  private readonly api = inject(ProfileApi);

  private readonly _profile = signal<ProfileResponse | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<ApiErrorInfo | null>(null);

  readonly profile = this._profile.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  readonly fullName = computed(() => this._profile()?.full_name ?? '');
  readonly email = computed(() => this._profile()?.email ?? '');
  readonly ordersCount = computed(() => this._profile()?.orders_count ?? 0);
  readonly totalSpentCents = computed(() => this._profile()?.total_spent_cents ?? 0);
  readonly memberSince = computed(() => this._profile()?.created_at ?? null);

  /** Primo nome, per il saluto dell'intestazione. */
  readonly firstName = computed(() => this.fullName().trim().split(/\s+/)[0] ?? '');

  /** Carica il profilo una volta sola. `force` per rileggerlo dal server. */
  load(force = false): void {
    if (this._loading()) return;
    if (!force && this._profile() !== null) return;

    this._loading.set(true);
    this._error.set(null);
    this.api.get().subscribe({
      next: (profile) => {
        this._profile.set(profile);
        this._loading.set(false);
      },
      error: (error: unknown) => {
        this._error.set(toApiError(error));
        this._loading.set(false);
      },
    });
  }

  reload(): void {
    this.load(true);
  }

  /** Aggiorna i campi utente dopo un `PATCH /profile`, conservando i contatori. */
  apply(user: UserPublic): void {
    this._profile.update((profile) => (profile ? { ...profile, ...user } : profile));
  }
}
