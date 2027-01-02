// Chat d'aide avec le support Pearl Streets : un ticket client (le même que
// dans l'app Pearl Streets, rubrique Aide), puis son salon en WebSocket où le
// bot du support répond et où l'équipe peut reprendre la main.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiPost, getTokens, refreshTokens } from './api';
import { isTokenExpired } from './security';
import { CONFIG } from './config';
import { urlSalon, ticketCree } from '../lib/chatAide';

const CLE_TICKET = 'PL_CHAT_AIDE_TICKET';

// Ticket déjà ouvert sur cet appareil, ou null.
export async function ticketEnCours() {
  try {
    return (await AsyncStorage.getItem(CLE_TICKET)) || null;
  } catch (_) {
    return null;
  }
}

export async function oublierTicket() {
  try {
    await AsyncStorage.removeItem(CLE_TICKET);
  } catch (_) {}
}

// Ticket d'une réponse de l'assistance touchée, dont le salon vient de s'ouvrir : il devient celui de l'appareil.
export async function garderTicket(id) {
  try {
    await AsyncStorage.setItem(CLE_TICKET, String(id));
  } catch (_) {}
}

// Ouvre un ticket avec la première question du client. Rend son ticket_id.
export async function ouvrirTicket(sujet, description) {
  const res = await apiPost('/users/support-tickets/create/', {
    subject: String(sujet || '').slice(0, 250),
    description: String(description || ''),
    ticket_category: 'other',
  });
  const id = ticketCree(res);
  if (!id) {
    const err = new Error((res && res.message) || 'ticket');
    throw err;
  }
  try {
    await AsyncStorage.setItem(CLE_TICKET, id);
  } catch (_) {}
  return id;
}

// Jeton d'accès valide du compte, ou null (non connecté).
export async function jetonAcces() {
  const t = await getTokens();
  if (!t || !t.access) return null;
  if (!isTokenExpired(t.access)) return t.access;
  if (!t.refresh) return null;
  const r = await refreshTokens(t.refresh);
  return (r && r.access) || null;
}

// Salon du ticket : le jeton passe par le sous-protocole (« jwt », jeton),
// jamais par l'adresse. Rend le WebSocket ouvert par l'appelant.
export function ouvrirSalon(ticketId, jeton) {
  return new WebSocket(urlSalon(CONFIG.API_URL, ticketId), ['jwt', jeton]);
}
