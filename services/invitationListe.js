// Invitation à « Ma liste » par un lien : créer, désactiver, lire, rejoindre. Chaque appel rend { etat, … } en temps
// borné et ne lève jamais d'exception.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiJsonWithStatus, getTokens } from './api';
import { codeInvitationValide } from '../lib/invitationEnAttente';
import { inviteLink } from '../lib/menus/partage';
import { noterPartage } from './partageApp';

const CHEMIN = '/users/list-share/invite-link/';
export const DELAI_INVITATION_MS = 10000;
// Lien créé sur cet appareil ({ code, expires_at }) : « Désactiver le lien » reste proposé tant qu'il est actif.
export const CLE_LIEN_CREE = 'INVITATION_LIEN_CREE';
const REFUS = { expired: 'expire', own: 'own', blocked: 'blocked', full: 'full' };

/** Réponse du serveur, ou null (hors ligne, délai dépassé, renouvellement du jeton compris). */
async function demander(method, chemin, corps) {
  let minuteur;
  const fin = new Promise((r) => {
    minuteur = setTimeout(() => r(null), DELAI_INVITATION_MS + 1000);
  });
  const appel = apiJsonWithStatus(method, chemin, corps, { timeoutMs: DELAI_INVITATION_MS }).catch(() => null);
  try {
    return await Promise.race([appel, fin]);
  } finally {
    clearTimeout(minuteur);
  }
}

const contenu = (res) => {
  const d = res && res.data;
  return (d && typeof d === 'object' && d.data && typeof d.data === 'object' ? d.data : d) || {};
};
const codeRefus = (res) => String(contenu(res).code || (res && res.data && res.data.code) || '');
const texte = (v) => (typeof v === 'string' ? v.trim() : '');
const adresse = (v) => (/^https?:\/\/\S+$/i.test(texte(v)) ? texte(v) : '');

/** Échec commun : hors ligne, session fermée, compte qui n'est pas un compte client, serveur indisponible. */
function echec(res) {
  if (!res) return 'horsLigne';
  if (res.status === 401) return 'auth';
  if (res.status === 403) return 'compte';
  return 'erreur';
}

async function connecte() {
  try {
    const jetons = await getTokens();
    return !!(jetons && jetons.access);
  } catch {
    return false;
  }
}

/** Lien créé ici et encore actif : vrai ou faux. */
export async function lienCreeActif(maintenant = Date.now()) {
  return !!(await lireLienCree(maintenant));
}

async function lireLienCree(maintenant) {
  try {
    const v = JSON.parse(await AsyncStorage.getItem(CLE_LIEN_CREE));
    if (!v || !codeInvitationValide(v.code)) return null;
    const fin = Date.parse(v.expires_at);
    return Number.isNaN(fin) || fin > maintenant ? v : null;
  } catch {
    return null;
  }
}

/** Crée (ou reprend) mon lien -> { etat:'ok', url } | 'auth' | 'compte' | 'horsLigne' | 'erreur'. */
export async function creerLienInvitation() {
  if (!(await connecte())) return { etat: 'auth' };
  const res = await demander('POST', CHEMIN, {});
  const d = contenu(res);
  const url = res && res.ok ? inviteLink(d.code) : '';
  if (!url) return { etat: res && res.ok ? 'erreur' : echec(res) };
  const avant = await lireLienCree(Date.now());
  if (!avant || avant.code !== d.code) noterPartage('invitation_creee');
  try {
    await AsyncStorage.setItem(CLE_LIEN_CREE, JSON.stringify({ code: d.code, expires_at: texte(d.expires_at) }));
  } catch {
    /* le lien marche quand même */
  }
  return { etat: 'ok', url };
}

/** Désactive mon lien ; déjà désactivé (404) compte comme réussi. */
export async function desactiverLienInvitation() {
  const res = await demander('DELETE', CHEMIN);
  if (!res || !(res.ok || res.status === 404)) return { etat: echec(res) };
  try {
    await AsyncStorage.removeItem(CLE_LIEN_CREE);
  } catch {
    /* redemandé au prochain appui */
  }
  return { etat: 'ok' };
}

/** Qui invite, sans compte -> { etat:'ok', nom, photo } | 'expire' | 'horsLigne' | 'erreur'. */
export async function lireInvitation(code) {
  if (!codeInvitationValide(code)) return { etat: 'expire' };
  const res = await demander('GET', `${CHEMIN}${encodeURIComponent(code)}/`);
  if (!res) return { etat: 'horsLigne' };
  if (res.status === 404) return { etat: 'expire' };
  if (!res.ok) return { etat: 'erreur' };
  const d = contenu(res);
  return { etat: 'ok', nom: texte(d.name), photo: adresse(d.profileImage) };
}

/** Rejoint la liste -> { etat:'ok', proprietaire } | 'expire' | 'own' | 'blocked' | 'full' | 'auth' | 'compte' | 'horsLigne' | 'erreur'. */
export async function rejoindreInvitation(code) {
  if (!codeInvitationValide(code)) return { etat: 'expire' };
  if (!(await connecte())) return { etat: 'auth' };
  const res = await demander('POST', `${CHEMIN}${encodeURIComponent(code)}/join/`, {});
  if (res && res.ok) {
    const o = contenu(res).owner;
    return { etat: 'ok', proprietaire: o && o.id != null ? String(o.id) : null };
  }
  const refus = REFUS[codeRefus(res)];
  if (refus) return { etat: refus };
  if (res && res.status === 404) return { etat: 'expire' };
  return { etat: echec(res) };
}
