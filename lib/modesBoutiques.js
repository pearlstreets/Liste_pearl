// Modes de réception (Click & Collect, Livraison) et minimum de commande des boutiques :
// /users/company/<id>/details, une lecture par boutique, 4 à la fois au plus. Gardés 5 minutes en mémoire
// et sur le téléphone : à l'ouverture suivante, les pastilles des cartes sont là tout de suite.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { avecConcurrence } from './limiteConcurrence';

export const DUREE_MS = 5 * 60 * 1000;
const CLE = 'shops:modes:v1';
const GARDE_MS = 7 * 24 * 60 * 60 * 1000; // au-delà : plus montrés, relus d'abord
const MAX_GARDES = 200;
const MAX_AVANCE = 60; // boutiques lues d'avance au lancement

const memoire = new Map(); // id -> { at, info }
const enCours = new Map(); // id -> Promise
let lecture = null; // lecture du téléphone, une seule fois
let ecriture = null; // minuteur : une seule écriture pour une série de lectures

/** Infos gardées sur le téléphone, remises en mémoire ; jamais d'erreur levée. */
export function hydraterModes(maintenant = Date.now()) {
  if (!lecture) {
    lecture = AsyncStorage.getItem(CLE)
      .then((raw) => {
        const g = raw ? JSON.parse(raw) : null;
        Object.entries(g && typeof g === 'object' ? g : {}).forEach(([id, e]) => {
          if (e && e.info && Number.isFinite(e.at) && maintenant - e.at < GARDE_MS && !memoire.has(id)) memoire.set(id, e);
        });
      })
      .catch(() => {});
  }
  return lecture;
}

function garder() {
  if (ecriture) return;
  ecriture = setTimeout(() => {
    ecriture = null;
    const lignes = [...memoire.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_GARDES);
    AsyncStorage.setItem(CLE, JSON.stringify(Object.fromEntries(lignes))).catch(() => {});
  }, 800);
}

/** Infos réelles d'une boutique (minimum, modes), relues après 5 minutes. Rejette si illisible. */
export function lireInfosBoutiqueMemo(id) {
  const cle = String(id);
  const deja = memoire.get(cle);
  if (deja && Date.now() - deja.at < DUREE_MS) return Promise.resolve(deja.info);
  if (enCours.has(cle)) return enCours.get(cle);
  const p = Promise.resolve()
    // Chargés à la demande : le lancement de l'app n'importe pas le parcours de commande.
    .then(() => require('../services/shops').getShopDetails(cle))
    .then((res) => {
      const info = require('../screens/cart/parcours/logique').lireInfosBoutique(res);
      if (info) {
        memoire.set(cle, { at: Date.now(), info });
        garder();
      }
      return info;
    })
    .finally(() => enCours.delete(cle));
  enCours.set(cle, p);
  return p;
}

/** { [id]: infos } déjà connues (même anciennes), sans réseau. */
export function infosConnues(ids) {
  const out = {};
  (ids || []).forEach((id) => {
    const e = memoire.get(String(id));
    if (e && e.info) out[String(id)] = e.info;
  });
  return out;
}

/** Au lancement : modes des boutiques lus d'avance, avant l'ouverture de Boutiques. */
export async function prechargerModes(ids) {
  await hydraterModes();
  const uniques = [...new Set((ids || []).filter((id) => id != null).map(String))].slice(0, MAX_AVANCE);
  await avecConcurrence(uniques, 4, (id) => lireInfosBoutiqueMemo(id).catch(() => null));
}

/** Pour les tests. */
export function resetModes() {
  memoire.clear();
  enCours.clear();
  lecture = null;
  if (ecriture) clearTimeout(ecriture);
  ecriture = null;
}
