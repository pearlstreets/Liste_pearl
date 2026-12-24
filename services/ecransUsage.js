// Mesure d'usage anonyme : écrans et onglets ouverts, étapes clés, dernier écran avant de quitter.
// Des noms fixes, rien d'autre : ni compte, ni jeton, ni identifiant d'appareil, ni texte saisi, ni contenu.
// Le réglage est celui des Menus (services/menusUsage.js) : coupé, rien n'est noté ni envoyé.
// Serveur : Marketplace, UserApp/ecrans_apps.py (noms affichés : ecrans_apps_catalogue.py).
import { useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from './api';
import { isMenusUsageEnabled } from './menusUsage';

export const ECRANS_KEY = 'ECRANS_USAGE';
export const PREMIER_KEY = 'ECRANS_USAGE_PREMIER';
export const ECRANS_PATH = '/users/app-usage/';
export const ECRANS_MAX = 50; // aussi le maximum accepté par le serveur en un envoi
export const ECRANS_DELAI_MS = 30000;
export const ECRANS_TIMEOUT_MS = 8000;
export const RECHERCHE_VIDE_MS = 1500;
const NOM = /^[A-Za-z][A-Za-z0-9_]{0,59}$/;
const GENRES = ['ecran', 'sortie', 'etape'];

let file = Promise.resolve();
let timer = null;
let envoi = null;
let abonnement = null;

/** Une écriture à la fois : deux évènements proches ne s'écrasent pas. */
function enFile(fn) {
  const p = file.then(fn);
  file = p.catch(() => {});
  return p.catch(() => null);
}

const valide = (x) => !!x && GENRES.includes(x.g) && typeof x.n === 'string' && NOM.test(x.n);

async function lire() {
  try {
    const brut = JSON.parse(await AsyncStorage.getItem(ECRANS_KEY));
    return Array.isArray(brut) ? brut.filter(valide).slice(-ECRANS_MAX) : [];
  } catch {
    return [];
  }
}

const ecrire = (q) => AsyncStorage.setItem(ECRANS_KEY, JSON.stringify(q));

function arreterMinuteur() {
  if (timer) clearTimeout(timer);
  timer = null;
}

function programmer() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    envoyerEcrans();
  }, ECRANS_DELAI_MS);
}

let enVol = 0; // évènements en cours d'envoi, en tête de file
function noter(g, n) {
  if (!valide({ g, n })) return Promise.resolve();
  return enFile(async () => {
    if (!(await isMenusUsageEnabled())) return;
    const q = [...(await lire()), { g, n }];
    // File pleine : ce qui sort par la tête n'est plus à retirer après l'envoi.
    enVol = Math.max(0, enVol - Math.max(0, q.length - ECRANS_MAX));
    await ecrire(q.slice(-ECRANS_MAX));
    programmer();
  });
}

/** Étape clé : premier article, recherche vide, inscription, panier, paiement. */
export const noterEtape = (nom) => noter('etape', nom);

/** Articles ajoutés à la liste. `listeVide` : aucun article avant, ni dans l'historique ; le premier n'est compté qu'une fois. */
export async function noterArticleListe(listeVide) {
  await noterEtape('article_liste');
  try {
    if (await AsyncStorage.getItem(PREMIER_KEY)) return;
    await AsyncStorage.setItem(PREMIER_KEY, '1');
    if (listeVide) await noterEtape('premier_article');
  } catch {
    // Jamais d'erreur visible.
  }
}

async function poster(events) {
  const ctrl = new AbortController();
  const garde = setTimeout(() => ctrl.abort(), ECRANS_TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}${ECRANS_PATH}`, {
      method: 'POST',
      credentials: 'omit', // aucun cookie de l'appareil ne doit accompagner les compteurs
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ app: 'list', events }),
      signal: ctrl.signal,
    });
    return res.status;
  } catch {
    return 0;
  } finally {
    clearTimeout(garde);
  }
}

/** Un seul essai par passage : ce qui n'est pas parti attend le prochain évènement ou lancement. */
export function envoyerEcrans() {
  if (envoi) return envoi;
  envoi = (async () => {
    try {
      if (!(await isMenusUsageEnabled())) return;
      const lot = await enFile(async () => {
        const q = await lire();
        enVol = q.length;
        return q;
      });
      if (!lot || !lot.length) return;
      const code = await poster(lot);
      // 400 et 413 : renvoyer le même lot ne servirait à rien.
      if (!((code >= 200 && code < 300) || code === 400 || code === 413)) return;
      await enFile(async () => ecrire((await lire()).slice(enVol)));
    } catch {
      // Jamais d'erreur visible.
    } finally {
      envoi = null;
    }
  })();
  return envoi;
}

/** Mesure coupée : ce qui attendait est effacé, rien ne part ensuite. */
export function viderEcrans() {
  arreterMinuteur();
  return enFile(() => ecrire([]));
}

// ---- Écran affiché ----
// `ouverts` : écrans déclarés, dans l'ordre d'ouverture (le dernier est par-dessus). Un écran d'onglet
// ne compte que si son onglet est affiché. Fermer une fenêtre ne recompte pas l'écran du dessous.
const ONGLETS_SIMPLES = { myList: 'ma_liste', profile: 'profil' };
let onglet = null;
let ouverts = [];

const affiches = () => ouverts.filter((x) => !x.onglet || x.onglet === onglet);

/** Écran au premier plan, ou null. */
export function ecranAffiche() {
  const v = affiches();
  return v.length ? v[v.length - 1].nom : ONGLETS_SIMPLES[onglet] || null;
}

function ouvrir(nom, ong) {
  const x = { nom, onglet: ong || null };
  ouverts = [...ouverts, x];
  if (affiches().includes(x)) noter('ecran', nom);
  return () => {
    ouverts = ouverts.filter((y) => y !== x);
  };
}

/** Onglet affiché (onReady et onStateChange de la navigation, app/Racine.js). */
export function noterOnglet(etat) {
  try {
    const route = etat && etat.routes && etat.routes[etat.index || 0];
    if (!route || route.name === onglet) return;
    onglet = route.name;
    const nom = ecranAffiche();
    if (nom) noter('ecran', nom);
  } catch {
    // Jamais d'erreur visible.
  }
}

/** Compte `nom` chaque fois qu'il s'ouvre (`actif` devient vrai, ou le nom change). */
export function useEcran(nom, actif = true, ongletDeLEcran = null) {
  useEffect(() => (actif && nom ? ouvrir(nom, ongletDeLEcran) : undefined), [nom, actif, ongletDeLEcran]);
}

/** Recherche sans résultat, une fois la saisie posée. Le texte cherché n'est ni gardé ni envoyé. */
export function useRechercheVide(vide, texte) {
  const dernier = useRef('');
  const q = String(texte || '').trim();
  useEffect(() => {
    if (!vide || q.length < 2 || dernier.current === q) return undefined;
    const id = setTimeout(() => {
      dernier.current = q;
      noterEtape('recherche_vide');
    }, RECHERCHE_VIDE_MS);
    return () => clearTimeout(id);
  }, [vide, q]);
}

/** Au démarrage ; un seul abonnement. App quittée : dernier écran noté, puis envoi. */
export function demarrerEcransUsage(appState) {
  programmer();
  if (abonnement || !appState) return;
  let parti = false;
  abonnement = appState.addEventListener('change', (etat) => {
    if (etat === 'active') parti = false;
    if (etat !== 'background' || parti) return;
    parti = true;
    arreterMinuteur();
    const nom = ecranAffiche();
    (nom ? noter('sortie', nom) : Promise.resolve()).then(() => {
      arreterMinuteur();
      return envoyerEcrans();
    });
  });
}
