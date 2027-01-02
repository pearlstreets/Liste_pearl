// Favoris communs avec Pearl Streets (même compte) : un GET, puis un POST seulement s'il y a quelque chose
// à envoyer. Règles de fusion : lib/favorisCommuns.js. Serveur sans la route, réseau coupé ou réponse
// illisible : rien ne change, le passage suivant reprend. Jamais d'erreur levée, jamais d'attente à l'écran.
import { apiJsonWithStatus, auChangementDeSession, compteDuJeton, getTokens } from './api';
import { getSecureItem } from './secureStorage';
import { integrerFavoris, onGesteFavori } from '../lib/favorisCompte';
import { cleanEtat, fusionnerCommuns, lireFavorisServeur, noterRefus } from '../lib/favorisCommuns';

const CHEMIN = '/users/list-favoris/';
export const DELAI_MIN_MS = 30 * 1000;
// Après la sauvegarde des menus (3 s), qui prend d'abord les changements des autres téléphones.
export const DELAI_GESTE_MS = 4000;
const PAUSE_SANS_ROUTE_MS = 60 * 60 * 1000;

let generation = 0; // change avec la session : une réponse en retard n'écrit plus rien
let minuteur = null;
let enCours = null;
let geste = false;
let prochain = 0;

/** Déconnexion ou changement de compte : tout échange en cours est abandonné. */
export function oublierFavorisCommuns() {
  generation++;
  if (minuteur) clearTimeout(minuteur);
  minuteur = null;
  enCours = null;
  geste = false;
  prochain = 0;
}

// Compte connecté, null au moindre doute (jetons et identité pas encore du même compte).
async function compteConnecte() {
  const jetons = await getTokens();
  if (!jetons || !jetons.access) return null;
  const auth = JSON.parse((await getSecureItem('KEY_AUTH')) || 'null');
  const id = auth && auth.id;
  if (id === null || id === undefined || id === '') return null;
  const porte = typeof compteDuJeton === 'function' ? compteDuJeton(jetons.access) : null;
  return porte === null || porte === String(id) ? String(id) : null;
}

// Nom -> id d'après les catalogues déjà en mémoire ; null si inconnu ou porté par plusieurs.
function chercheur() {
  let index = null;
  return (genre, nom) => {
    try {
      if (!index) index = require('../lib/shopsCache').idsParNom();
      const ids = index[genre].get(nom);
      return ids && ids.size === 1 ? [...ids][0] : null;
    } catch {
      return null;
    }
  };
}

// À la file des favoris, et seulement si l'appareil porte bien les données de ce compte.
const integrer = (P, compte, valide, envoi = null) =>
  integrerFavoris(async (L, etatLu, proprietaire) => {
    if (!valide() || proprietaire !== compte) return null;
    let etat = cleanEtat(etatLu);
    // État d'un autre compte : oublié. Sans compte (cœurs touchés avant la connexion) : repris.
    if (etat.compte && etat.compte !== compte) etat = cleanEtat(null);
    etat.compte = compte;
    if (envoi) etat = noterRefus(etat, envoi, P);
    return fusionnerCommuns(L, P, etat, { chercher: chercheur(), lecture: !envoi });
  });

async function passage() {
  const g = generation;
  const valide = () => g === generation;
  const avaitGeste = geste;
  try {
    const compte = await compteConnecte();
    if (!compte || !valide()) return;
    geste = false;
    prochain = Date.now() + DELAI_MIN_MS;
    const res = await apiJsonWithStatus('GET', CHEMIN);
    if (!valide()) return;
    if (res && res.status === 404) prochain = Date.now() + PAUSE_SANS_ROUTE_MS;
    const P = res && res.ok ? lireFavorisServeur(res.data) : null;
    if (!P) {
      geste = geste || avaitGeste;
      return;
    }
    let r = await integrer(P, compte, valide);
    if (r && r.envoi && valide()) {
      const { envoi } = r;
      const put = await apiJsonWithStatus('POST', CHEMIN, envoi);
      if (!valide()) return;
      const Q = put && put.ok ? lireFavorisServeur(put.data) : null;
      if (!Q) {
        geste = geste || avaitGeste;
        return;
      }
      const relire = r.relire;
      // Ce qui reste à envoyer est noté (attente) : repris au passage suivant, jamais en boucle.
      r = await integrer(Q, compte, valide, envoi);
      if (r && relire) r.relire = true;
    }
    if (r && r.relire && valide()) planifier(DELAI_MIN_MS);
  } catch {
    if (valide()) geste = geste || avaitGeste;
  }
}

function lancer() {
  if (enCours) return enCours;
  if (minuteur) clearTimeout(minuteur);
  minuteur = null;
  const p = passage().finally(() => {
    if (enCours === p) enCours = null;
  });
  enCours = p;
  return p;
}

function planifier(delai) {
  if (minuteur) clearTimeout(minuteur);
  minuteur = setTimeout(() => {
    minuteur = null;
    // Un cœur touché pendant un passage : repris juste après lui.
    if (enCours) planifier(DELAI_GESTE_MS);
    else lancer();
  }, delai);
  if (minuteur && typeof minuteur.unref === 'function') minuteur.unref();
}

/**
 * Lancement, retour dans l'app, écran Favoris : passage si le dernier date de plus de DELAI_MIN_MS ou si un
 * cœur a été touché depuis. Rend la promesse du passage (jamais rejetée), ou undefined.
 */
export function demanderFavorisCommuns() {
  if (Date.now() < prochain && !(geste && prochain - Date.now() <= DELAI_MIN_MS)) return undefined;
  return lancer();
}

onGesteFavori(() => {
  geste = true;
  if (prochain - Date.now() <= DELAI_MIN_MS) planifier(DELAI_GESTE_MS);
});
if (typeof auChangementDeSession === 'function') auChangementDeSession(oublierFavorisCommuns);
