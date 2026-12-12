// Partage : mémoire des propositions déjà faites (une par événement) et code de parrainage du compte.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiJsonWithStatus, getTokens } from './api';
import { claimEvent, cleanProposed, cleanReferral } from '../lib/menus/partage';

export const PROPOSED_KEY = 'MENUS_SHARE_PROPOSED';
const REFERRAL_PATH = '/users/wallet/referral-link/';
let file = Promise.resolve();

/** Vrai une seule fois par clé d'événement, même appelé en parallèle ; faux en cas d'échec de stockage. */
export function claimProposal(key) {
  const run = file.then(async () => {
    try {
      const raw = await AsyncStorage.getItem(PROPOSED_KEY);
      let list = [];
      try {
        list = cleanProposed(raw ? JSON.parse(raw) : []);
      } catch {}
      const r = claimEvent(list, key);
      if (!r.ok) return false;
      await AsyncStorage.setItem(PROPOSED_KEY, JSON.stringify(r.list));
      return true;
    } catch {
      return false;
    }
  });
  file = run.catch(() => {});
  return run;
}

/**
 * Parrainage Pearl Streets du compte connecté : { code, link }, ou null (sans compte, hors ligne,
 * pas encore de code et create faux). create vrai : le serveur crée le code à la demande de la personne.
 */
export async function fetchReferral({ create = false } = {}) {
  try {
    const tokens = await getTokens();
    if (!tokens || !tokens.access) return null;
    const path = create ? REFERRAL_PATH : `${REFERRAL_PATH}?create=0`;
    const res = await apiJsonWithStatus('GET', path, undefined, { timeoutMs: 8000 });
    return res.ok ? cleanReferral(res.data) : null;
  } catch {
    return null;
  }
}

export async function hasAccount() {
  try {
    const tokens = await getTokens();
    return !!(tokens && tokens.access);
  } catch {
    return false;
  }
}
