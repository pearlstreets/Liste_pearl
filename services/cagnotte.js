// Cagnotte Pearl Streets (même compte qu'AppUser) : solde disponible lu sur
// GET /users/wallet/summary/?create=0 (BASE_URL contient déjà /api/v1).
// `?create=0` : le serveur ne crée pas de code de parrainage d'office.
// Après un paiement, rafraichirCagnotte() relit le solde et prévient les
// écrans abonnés (Profil) par CAGNOTTE_CHANGE.
import { DeviceEventEmitter } from 'react-native';
import { apiGet } from './api';
import { soldeDepuisResume } from '../lib/cagnotte';

export const CAGNOTTE_CHANGE = 'PL_CAGNOTTE_CHANGE';

// { solde, minimum }. Lève sur une erreur réseau (l'appelant masque la ligne).
export async function lireCagnotte() {
  const r = await apiGet('/users/wallet/summary/?create=0');
  return soldeDepuisResume(r);
}

// Relit le solde et le diffuse. Jamais d'erreur : null si illisible.
export async function rafraichirCagnotte() {
  try {
    const c = await lireCagnotte();
    DeviceEventEmitter.emit(CAGNOTTE_CHANGE, c);
    return c;
  } catch {
    return null;
  }
}
