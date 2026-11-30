// Connexion avec l'app Pearl Streets : Pearl List ouvre
// pearlstreets://connexion-list?challenge=…&state=…, l'utilisateur autorise
// dans l'app Pearl Streets, qui rouvre pearl-list://connexion-pearlstreets?code=…&state=….
// Le code est échangé (avec le `verifier` gardé ici) contre la même réponse
// que la connexion par e-mail, puis la suite est la même (finaliserConnexion).
// La demande en attente est gardée en mémoire ET dans le stockage chiffré
// 10 minutes : un redémarrage à froid de Pearl List entre-temps marche.
import { Linking, Platform } from 'react-native';
import {
  DUREE_ATTENTE_MS, attenteValable, challengeDe, lienPearlStreets, lireRetour,
  nouveauState, nouveauVerifier, stateValide,
} from '../lib/pkce';
import { getSecureItem, setSecureItem, removeSecureItem } from './secureStorage';
import { apiJsonWithStatus } from './api';
import { finaliserConnexion } from './auth';
import { purgerSessionSiNonConservee } from '../screens/auth/session';

const CLE_ATTENTE = 'PEARL_STREETS_CONNEXION';
const CHEMIN_ECHANGE = '/user/list-link/redeem/';
const DELAI_ECHANGE_MS = 15000;

export const STORE_PEARL_STREETS = {
  ios: 'https://apps.apple.com/app/pearl-streets/id6742017633',
  android: 'https://play.google.com/store/apps/details?id=com.marketplace.users',
};

let attenteMemoire = null;
let enCours = false;
const codesTraites = new Set();
const ecouteurs = new Set();
let resultatNonLu = null;
let nbBoutons = 0;

// Résultat : { ok: true } ou { erreur: 'installer' | 'refus' | 'echec' | 'code_invalide' | 'expire' | 'timeout' },
// plus { enCours: true|false } pendant l'échange du code.
function publier(r) {
  if (!r.enCours && r.enCours !== false && !ecouteurs.size) resultatNonLu = r;
  for (const f of Array.from(ecouteurs)) { try { f(r); } catch {} }
}

// Abonnement aux résultats ; un résultat arrivé avant l'abonnement
// (lien reçu au démarrage à froid) est remis aussitôt.
export function ecouterConnexionPearlStreets(f) {
  ecouteurs.add(f);
  if (resultatNonLu) { const r = resultatNonLu; resultatNonLu = null; try { f(r); } catch {} }
  return () => { ecouteurs.delete(f); };
}

// Un bouton visible affiche lui-même les erreurs ; sinon la racine les affiche.
export function boutonMonte() {
  nbBoutons += 1;
  return () => { nbBoutons = Math.max(0, nbBoutons - 1); };
}
export const boutonVisible = () => nbBoutons > 0;
export const echangeEnCours = () => enCours;

async function lireAttente() {
  if (attenteValable(attenteMemoire)) return attenteMemoire;
  try {
    const raw = await getSecureItem(CLE_ATTENTE);
    const a = raw ? JSON.parse(raw) : null;
    if (attenteValable(a)) { attenteMemoire = a; return a; }
    if (a) return { expiree: true };
  } catch {}
  return null;
}

async function oublierAttente() {
  attenteMemoire = null;
  try { await removeSecureItem(CLE_ATTENTE); } catch {}
}

// Bouton « Continuer avec Pearl Streets ». Rend { ok: true } si l'app
// Pearl Streets s'est ouverte, { erreur: 'installer' } sinon.
export async function demarrerConnexionPearlStreets() {
  if (Platform.OS === 'web') return { erreur: 'installer' };
  const verifier = nouveauVerifier();
  const state = nouveauState();
  const attente = { verifier, state, expiresAt: Date.now() + DUREE_ATTENTE_MS };
  attenteMemoire = attente;
  try { await setSecureItem(CLE_ATTENTE, JSON.stringify(attente)); } catch {}
  try {
    await Linking.openURL(lienPearlStreets(challengeDe(verifier), state));
    return { ok: true };
  } catch {
    await oublierAttente();
    return { erreur: 'installer' };
  }
}

// Échange du code. `reponse` : { ok, status, data } de apiJsonWithStatus.
export function erreurEchange(reponse) {
  const data = reponse && reponse.data;
  if (reponse && reponse.ok && data && data.status && data.access_token) return null;
  if (data && data.error === 'code_invalide') return 'code_invalide';
  return 'echec';
}

// Lien pearl-list://connexion-pearlstreets reçu (démarrage à froid ou app ouverte).
export async function traiterLienPearlStreets(url) {
  const retour = lireRetour(url);
  if (!retour) return false;
  const cle = retour.code || `${retour.erreur}:${retour.state}`;
  if (codesTraites.has(cle)) return true;
  codesTraites.add(cle);
  const attente = await lireAttente();
  // Aucune demande en cours sur ce téléphone (lien rejoué après un
  // rechargement, déjà traité) : ignoré sans message.
  if (!attente) return true;
  if (attente.expiree) { await oublierAttente(); publier({ erreur: 'expire' }); return true; }
  if (!stateValide(attente.state, retour.state)) { publier({ erreur: 'expire' }); return true; }
  await oublierAttente();
  if (!retour.code) {
    publier({ erreur: retour.erreur === 'refus' ? 'refus' : 'echec' });
    return true;
  }
  enCours = true;
  publier({ enCours: true });
  let resultat;
  try {
    // « Rester connecté » décoché : la purge du démarrage passe AVANT les jetons neufs.
    await purgerSessionSiNonConservee();
    const rep = await apiJsonWithStatus('POST', CHEMIN_ECHANGE, { code: retour.code, verifier: attente.verifier }, { timeoutMs: DELAI_ECHANGE_MS });
    const err = erreurEchange(rep);
    if (err) resultat = { erreur: err };
    else {
      const r = await finaliserConnexion(rep.data);
      resultat = r && r.success ? { ok: true } : { erreur: 'echec' };
    }
  } catch (e) {
    resultat = { erreur: e && e.name === 'AbortError' ? 'timeout' : 'echec' };
  }
  enCours = false;
  publier({ enCours: false });
  publier(resultat);
  return true;
}

// Écoute des liens, prise au chargement du module (racine de l'app).
let branche = false;
export function brancherLiensPearlStreets() {
  if (branche) return;
  branche = true;
  try {
    Linking.getInitialURL().then((u) => { if (u) traiterLienPearlStreets(u); }).catch(() => {});
    Linking.addEventListener('url', (e) => { if (e && e.url) traiterLienPearlStreets(e.url); });
  } catch {}
}
