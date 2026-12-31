// Connexion avec l'app Pearl Streets : Pearl List ouvre
// pearlstreets://connexion-list?challenge=…&state=…, l'utilisateur autorise
// dans l'app Pearl Streets, qui rouvre pearl-list://connexion-pearlstreets?code=…&state=…
// (Android, intention explicite vers ce paquet) ou, sur iOS,
// https://pearlstreets.com/list-connexion/retour?code=…&state=… (lien universel
// que seule Pearl List ouvre : iOS ne dit pas à Pearl Streets quelle app l'a
// ouverte, le code ne doit donc jamais passer par pearl-list://).
// Le code est échangé (avec le `verifier` gardé ici) contre la même réponse
// que la connexion par e-mail, puis la suite est la même (finaliserConnexion).
// La demande en attente est gardée en mémoire ET dans le stockage chiffré
// 10 minutes : un redémarrage à froid de Pearl List entre-temps marche.
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DUREE_ATTENTE_MS, attenteValable, challengeDe, lienPearlStreets, lireRetour,
  nouveauState, nouveauVerifier, sourceValide, stateValide, versionAuMoins,
} from '../lib/pkce';
import { getSecureItem, setSecureItem, removeSecureItem } from './secureStorage';
import { apiJsonWithStatus } from './api';
import { finaliserConnexion } from './auth';
import { KEY_RESTER_CONNECTE, purgerSessionSiNonConservee } from '../screens/auth/session';

const CLE_ATTENTE = 'PEARL_STREETS_CONNEXION';
const CHEMIN_ECHANGE = '/user/list-link/redeem/';
const DELAI_ECHANGE_MS = 15000;
// Retour au premier plan : iOS coupe les connexions restées ouvertes, la première
// requête échoue aussitôt (« connexion perdue ») sans atteindre le serveur. Pauses
// avant chaque nouvel essai de l'échange, sur erreur réseau seulement.
const PAUSES_ECHANGE_MS = [400, 1200, 2500];

// Android : le lien part à l'activité de l'app Pearl Streets NOMMÉE (paquet
// + classe), jamais au premier venu qui déclare le schéma pearlstreets:// ;
// une autre app ne peut donc pas recevoir le challenge et le state.
export const ACTIVITE_PEARL_STREETS_ANDROID = {
  packageName: 'com.marketplace.users',
  className: 'com.marketplace.users.MainActivity',
};
const ACTION_VIEW = 'android.intent.action.VIEW';
const FLAG_ACTIVITY_NEW_TASK = 0x10000000;
const DELAI_OUVERTURE_MS = 1500;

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

// Résultat : { ok: true } ou { erreur: 'installer' | 'refus' | 'echec' | 'code_invalide' | 'expire' | 'timeout' | 'stockage_plein' },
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

// Générateur cryptographique : globalThis.crypto s'il existe, sinon
// expo-crypto (module natif, absent des binaires d'avant son ajout). null :
// aucun générateur sûr, la connexion n'est pas proposée (jamais Math.random).
export function sourceAlea() {
  const g = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (sourceValide(g)) return g;
  try {
    const c = require('expo-crypto');
    if (sourceValide(c)) { c.getRandomValues(new Uint8Array(1)); return c; }
  } catch {}
  return null;
}

// Android : expo-intent-launcher (module natif) ou null.
function lanceurAndroid() {
  try {
    const l = require('expo-intent-launcher');
    return l && typeof l.startActivityAsync === 'function' ? l : null;
  } catch { return null; }
}

// iOS : le retour par lien universel n'est sûr qu'à partir du binaire 1.0.21.
// Le domaine pearlstreets.com est déclaré depuis 1.0.18, mais iOS ne relit
// apple-app-site-association (où /list-connexion/* a été réservé à Pearl List
// le 14/12/2026) qu'à l'installation ou à la mise à jour de l'app : avant
// 1.0.21, le lien ouvrirait Safari et le code serait perdu.
export const VERSION_RETOUR_HTTPS_IOS = '1.0.21';
export function retourHttpsIos() {
  if (Platform.OS !== 'ios') return false;
  try {
    return versionAuMoins(require('expo-application').nativeApplicationVersion, VERSION_RETOUR_HTTPS_IOS);
  } catch { return false; }
}

// Le bouton n'est montré que si le lien peut partir en sécurité.
export function connexionPearlStreetsDisponible() {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'ios' && !retourHttpsIos()) return false;
  if (!sourceAlea()) return false;
  if (Platform.OS === 'android' && !lanceurAndroid()) return false;
  return true;
}

// Ouvre le lien dans l'app Pearl Streets. Android : activité nommée ; le
// lanceur rejette aussitôt si l'app n'est pas installée.
async function ouvrirPearlStreets(url) {
  if (Platform.OS !== 'android') { await Linking.openURL(url); return; }
  const l = lanceurAndroid();
  if (!l) throw new Error('lanceur_indisponible');
  const p = l.startActivityAsync(ACTION_VIEW, { ...ACTIVITE_PEARL_STREETS_ANDROID, data: url, flags: FLAG_ACTIVITY_NEW_TASK });
  p.catch(() => {});
  await Promise.race([p, new Promise((r) => setTimeout(r, DELAI_OUVERTURE_MS))]);
}

// Bouton « Continuer avec Pearl Streets ». Rend { ok: true } si l'app
// Pearl Streets s'est ouverte, { erreur: 'installer' } sinon, { erreur: 'echec' }
// sans générateur cryptographique.
export async function demarrerConnexionPearlStreets() {
  if (Platform.OS === 'web') return { erreur: 'installer' };
  const source = sourceAlea();
  if (!source) return { erreur: 'echec' };
  let verifier;
  let state;
  try {
    verifier = nouveauVerifier(source);
    state = nouveauState(source);
  } catch {
    return { erreur: 'echec' };
  }
  const attente = { verifier, state, expiresAt: Date.now() + DUREE_ATTENTE_MS };
  attenteMemoire = attente;
  try { await setSecureItem(CLE_ATTENTE, JSON.stringify(attente)); } catch {}
  try {
    await ouvrirPearlStreets(lienPearlStreets(challengeDe(verifier), state, retourHttpsIos()));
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

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// Échange du code, repris si le réseau a coupé (code 'RESEAU'). Délai dépassé : pas
// de reprise, le serveur a pu consommer le code.
async function echangerCode(corps) {
  for (let essai = 0; ; essai += 1) {
    try {
      return await apiJsonWithStatus('POST', CHEMIN_ECHANGE, corps, { timeoutMs: DELAI_ECHANGE_MS });
    } catch (e) {
      if (!e || e.code !== 'RESEAU' || essai >= PAUSES_ECHANGE_MS.length) throw e;
      await attendre(PAUSES_ECHANGE_MS[essai]);
    }
  }
}

// Lien de retour reçu (pearl-list:// ou lien universel https, démarrage à froid ou app ouverte).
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
    const rep = await echangerCode({ code: retour.code, verifier: attente.verifier });
    const err = erreurEchange(rep);
    if (err) resultat = { erreur: err };
    else {
      const r = await finaliserConnexion(rep.data);
      // « Rester connecté » n'est pas montré avec ce bouton : un ancien « non »
      // ne doit pas fermer cette nouvelle session au prochain lancement.
      if (r && r.success) {
        await AsyncStorage.setItem(KEY_RESTER_CONNECTE, 'true').catch(() => {});
      }
      // Compte réellement connecté, montré à l'utilisateur : un code venu
      // d'un autre compte que le sien se voit tout de suite.
      const u = (r && r.user) || {};
      const compte = u.email || u.username || null;
      resultat = r && r.success ? (compte ? { ok: true, compte } : { ok: true })
        : { erreur: r && r.message === 'stockage_plein' ? r.message : 'echec' };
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
