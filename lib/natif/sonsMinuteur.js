// Sons d'un minuteur de cuisine qui tourne, écran ouvert (lib/natif/sons.js) :
// - tic-tac discret en boucle ;
// - tic-tac rapide sur les 10 dernières secondes ;
// - compte 3-2-1 sur les 3 dernières ; la sonnerie de fin reste jouée par l'écran (feedback('timer')).
// Un seul tic-tac pour tout l'écran, réglé sur le minuteur le plus proche de la fin, quel que soit le nombre de
// minuteurs (étapes, cuissons, minuteurs libres) : chaque écran déclare les siens par useSonsMinuteurs.
// Silence dès qu'aucun minuteur ne tourne (pause, annulation, fin), quand l'écran se ferme ou quand l'app
// passe en arrière-plan.
// Ambiance du lancement selon la cuisson : bulles pour l'eau, grésillement pour la poêle, quelques secondes.
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { jouerSon, demarrerBoucle, arreterBoucle } from './sons';

export const RAPIDE_MS = 10000;
export const COMPTE_MS = 3000;
export const VOLUME_TICTAC = 0.35;
export const VOLUME_TICTAC_RAPIDE = 0.45;
export const AMBIANCE_MS = 4000;
const PAS_MS = 250;

/** Son du moment pour le minuteur le plus proche de la fin : 'tictac' | 'tictac_rapide' | 'compte' | null. */
export function sonDuMoment(restantMs) {
  if (!(restantMs > 0)) return null;
  if (restantMs > RAPIDE_MS) return 'tictac';
  if (restantMs > COMPTE_MS) return 'tictac_rapide';
  return 'compte';
}

const sansAccents = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
const POELE =
  /\bpoele|sauteuse|\bwok\b|faire (revenir|dorer|sauter|griller)|\bsaisir|\bfrire|friture|rissoler|\bgriller|\bdorer\b|\bpan\b|\bfry|\bsear|\bsaute/;
const EAU = /\beau\b|bouill|fremi|mijot|pocher|blanchir|\bwater\b|\bboil|\bsimmer/;

/**
 * Ambiance d'une cuisson au lancement : 'bulles' (eau, pâtes, mijoté), 'poele' (poêle, friture) ou null
 * (four : il annonce seulement qu'il est chaud, par le son « prêt »).
 * cuisson : { kind: 'eau'|'four'|'cuisson'|'feu'|'repos', starch, oven } ; texte : l'étape (en français de préférence).
 */
export function ambianceDe(cuisson, texte) {
  const c = cuisson || {};
  if (c.kind === 'four' || c.kind === 'repos' || c.oven) return null;
  if (c.kind === 'eau' || c.starch) return 'bulles';
  const f = sansAccents(texte);
  if (/\bfour\b|enfourn|\boven\b/.test(f)) return null;
  if (POELE.test(f)) return 'poele';
  if (EAU.test(f)) return 'bulles';
  return null;
}

/** Lancement d'un minuteur : remontage, puis l'ambiance de la cuisson quelques secondes. */
export function sonLancement(ambiance) {
  jouerSon('remontage');
  if (ambiance === 'bulles' || ambiance === 'poele')
    demarrerBoucle(ambiance, { dureeMs: AMBIANCE_MS, volume: 0.6 });
}

/* ------------------------------------- tic-tac partagé ------------------------------------- */

const sources = new Map(); // source -> [{ cle, finA }]
const comptes = new Map(); // `${source}:${cle}` -> fin pour laquelle le 3-2-1 a joué
const vusLoin = new Set(); // minuteurs vus à plus de 3 s de la fin (pas de 3-2-1 sur une reprise à 1 s)
let minuterie = null;
let abonnementApp = null;
let enAvant = true;

function silence() {
  arreterBoucle('tictac');
  arreterBoucle('tictac_rapide');
}

function arreter() {
  clearInterval(minuterie);
  minuterie = null;
  if (abonnementApp && abonnementApp.remove) abonnementApp.remove();
  abonnementApp = null;
  silence();
}

/** Un pas : règle le tic-tac sur le minuteur le plus proche. Exporté pour les tests. */
export function _pas(now = Date.now()) {
  if (!enAvant) {
    silence();
    return null;
  }
  let proche = null;
  sources.forEach((liste, source) =>
    liste.forEach((m) => {
      const reste = m.finA - now;
      if (reste > 0 && (!proche || reste < proche.reste)) proche = { ...m, source, reste };
    })
  );
  const son = sonDuMoment(proche ? proche.reste : 0);
  if (son === 'tictac') {
    arreterBoucle('tictac_rapide');
    demarrerBoucle('tictac', { volume: VOLUME_TICTAC });
  } else if (son === 'tictac_rapide') {
    arreterBoucle('tictac');
    demarrerBoucle('tictac_rapide', { volume: VOLUME_TICTAC_RAPIDE });
  } else silence();
  if (proche) {
    const k = `${proche.source}:${proche.cle}`;
    if (proche.reste > COMPTE_MS) vusLoin.add(k);
    const deja = comptes.get(k);
    // fin déplacée (+1 min, reprise après pause) : le 3-2-1 rejouera
    if (deja && Math.abs(deja - proche.finA) > 2000) comptes.delete(k);
    if (son === 'compte' && vusLoin.has(k) && !comptes.has(k)) {
      comptes.set(k, proche.finA);
      jouerSon('compte_321');
    }
  }
  return son;
}

function demarrer() {
  if (minuterie) return;
  try {
    enAvant = !AppState.currentState || AppState.currentState === 'active';
    abonnementApp = AppState.addEventListener('change', (st) => {
      enAvant = st === 'active';
      _pas();
    });
  } catch {
    abonnementApp = null;
  }
  minuterie = setInterval(() => _pas(), PAS_MS);
}

/** Déclare les minuteurs qui tournent sur un écran : [{ cle, finA (ms) }]. Liste vide : rien ne tourne. */
export function signalerMinuteurs(source, liste) {
  const ok = (Array.isArray(liste) ? liste : []).filter((m) => m && m.finA > 0);
  if (ok.length) sources.set(source, ok);
  else sources.delete(source);
  if (!sources.size) {
    arreter();
    return;
  }
  demarrer();
  _pas();
}

/** Écran fermé : ses minuteurs ne comptent plus. */
export function retirerMinuteurs(source) {
  signalerMinuteurs(source, []);
}

/**
 * Hook : déclare à chaque rendu les minuteurs qui tournent (ceux en pause n'y sont pas), et les retire quand
 * l'écran se ferme.
 */
export function useSonsMinuteurs(source, liste) {
  const sig = (Array.isArray(liste) ? liste : [])
    .map((m) => `${m.cle}@${Math.round(m.finA / 500)}`)
    .join('|');
  useEffect(() => {
    signalerMinuteurs(source, liste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, sig]);
  useEffect(() => () => retirerMinuteurs(source), [source]);
}

/** Pour les tests. */
export function _resetSonsMinuteurPourTests() {
  sources.clear();
  comptes.clear();
  vusLoin.clear();
  arreter();
  enAvant = true;
}
