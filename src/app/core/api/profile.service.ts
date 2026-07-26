/** Profilo dell'utente e rubrica indirizzi. Tutto autenticato. */
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { BaseApi } from './base-api.service';
import type {
  Address,
  AddressCreateInput,
  AddressUpdateInput,
  ChangePasswordInput,
  DeleteAccountInput,
  ItemsResponse,
  ProfileResponse,
  UpdateProfileInput,
  UserPublic,
  Uuid,
} from './models';

@Injectable({ providedIn: 'root' })
export class ProfileApi extends BaseApi {
  /** `GET /api/v1/profile` 🔒 — dati utente più contatori d'acquisto. */
  get(): Observable<ProfileResponse> {
    return this.http.get<ProfileResponse>(this.url('/profile'));
  }

  /** `PATCH /api/v1/profile` 🔒 */
  update(input: UpdateProfileInput): Observable<UserPublic> {
    return this.http.patch<UserPublic>(this.url('/profile'), input);
  }

  /** `POST /api/v1/profile/change-password` 🔒 → 204 · 401 se la password attuale è errata. */
  changePassword(input: ChangePasswordInput): Observable<void> {
    return this.http.post<void>(this.url('/profile/change-password'), input);
  }

  /** `GET /api/v1/profile/addresses` 🔒 */
  listAddresses(): Observable<ItemsResponse<Address>> {
    return this.http.get<ItemsResponse<Address>>(this.url('/profile/addresses'));
  }

  /** `POST /api/v1/profile/addresses` 🔒 → 201 */
  createAddress(input: AddressCreateInput): Observable<Address> {
    return this.http.post<Address>(this.url('/profile/addresses'), input);
  }

  /** `PATCH /api/v1/profile/addresses/{id}` 🔒 */
  updateAddress(id: Uuid, input: AddressUpdateInput): Observable<Address> {
    return this.http.patch<Address>(this.url(`/profile/addresses/${encodeURIComponent(id)}`), input);
  }

  /** `DELETE /api/v1/profile/addresses/{id}` 🔒 → 204 */
  deleteAddress(id: Uuid): Observable<void> {
    return this.http.delete<void>(this.url(`/profile/addresses/${encodeURIComponent(id)}`));
  }

  /**
   * `DELETE /api/v1/profile` 🔒 → 204 — anonimizza i dati personali **conservando** gli
   * ordini (obbligo fiscale) e revoca tutte le sessioni.
   */
  deleteAccount(input: DeleteAccountInput): Observable<void> {
    return this.http.delete<void>(this.url('/profile'), { body: input });
  }
}
