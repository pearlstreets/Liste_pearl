// Accès unique au moteur de goûts depuis les écrans (contrat : lib/menus/gouts.js).
// Le moteur est chargé par un require protégé : absent (pas encore fusionné), on prend le remplaçant
// neutre lib/menus/goutsStub.js. Chaque appel est protégé et rend toujours une promesse : un moteur
// en erreur ou d'une ancienne forme ne fait jamais planter l'écran.
import {
  noterRecette as stubNoter,
  refuserRecette as stubRefuser,
  preferenceIngredient as stubPreference,
  lireGouts as stubLire,
  effacerRefus as stubEffacer,
  listeRefusDefinitifs as stubRefus,
  raisonsRepas as stubRaisons,
  duelSuivant as stubDuel,
  enregistrerDuel as stubEnregistrer,
} from '../../../lib/menus/goutsStub';

const stub = {
  noterRecette: stubNoter,
  refuserRecette: stubRefuser,
  preferenceIngredient: stubPreference,
  lireGouts: stubLire,
  effacerRefus: stubEffacer,
  listeRefusDefinitifs: stubRefus,
  raisonsRepas: stubRaisons,
  duelSuivant: stubDuel,
  enregistrerDuel: stubEnregistrer,
};

let moteur = null;
function charger() {
  if (moteur) return moteur;
  let m = null;
  try {
    // eslint-disable-next-line global-require
    m = require('../../../lib/menus/gouts');
  } catch {
    m = null;
  }
  moteur = m && typeof m === 'object' ? m : stub;
  return moteur;
}

/** Fonction `nom` du moteur, sinon celle du remplaçant. */
function fonction(nom) {
  const m = charger();
  if (m && typeof m[nom] === 'function') return m[nom];
  return stub[nom];
}

/** Appel protégé : rend une promesse qui ne rejette jamais (`repli` en cas d'erreur). */
function appeler(nom, args, repli) {
  try {
    return Promise.resolve(fonction(nom)(...args)).catch(() => repli);
  } catch {
    return Promise.resolve(repli);
  }
}

export const NOTES = ['aime', 'bof', 'pasAime'];
export const NIVEAUX = ['adore', 'neutre', 'evite', 'jamais'];

export const noterRecette = (id, note, personId) =>
  NOTES.includes(note) && id ? appeler('noterRecette', personId ? [id, note, personId] : [id, note], false) : Promise.resolve(false);
export const refuserRecette = (id, opts) =>
  id ? appeler('refuserRecette', [id, { definitif: !!(opts && opts.definitif) }], false) : Promise.resolve(false);
export const preferenceIngredient = (personId, ingredient, niveau) =>
  NIVEAUX.includes(niveau) && ingredient
    ? appeler('preferenceIngredient', [personId || null, ingredient, niveau], false)
    : Promise.resolve(false);
export const lireGouts = () =>
  appeler('lireGouts', [], {}).then((v) => (v && typeof v === 'object' ? v : {}));
export const effacerRefus = (id) => (id ? appeler('effacerRefus', [id], false) : Promise.resolve(false));
export const listeRefusDefinitifs = () =>
  appeler('listeRefusDefinitifs', [], []).then((v) => (Array.isArray(v) ? v : []));
export const raisonsRepas = (recipe, ctx) =>
  recipe
    ? appeler('raisonsRepas', [recipe, ctx || {}], []).then((v) => (Array.isArray(v) ? v : []))
    : Promise.resolve([]);
export const duelSuivant = (ctx) =>
  appeler('duelSuivant', [ctx || {}], null).then((v) => (v && typeof v === 'object' ? v : null));
export const enregistrerDuel = (gagnantId, perdantId) =>
  gagnantId && perdantId && gagnantId !== perdantId
    ? appeler('enregistrerDuel', [gagnantId, perdantId], false)
    : Promise.resolve(false);

/** Pour les tests : force un moteur (null = rechargement). */
export function _moteurPourTests(m) {
  moteur = m;
}
