// Accès unique au moteur de goûts depuis les écrans (lib/menus/gouts.js). Chaque appel est protégé et rend
// toujours une promesse : un moteur en erreur ou une valeur d'une ancienne forme ne fait jamais planter l'écran.
import * as vraiMoteur from '../../../lib/menus/gouts';

let moteur = null;
const charger = () => moteur || vraiMoteur;

/** Fonction `nom` du moteur, null si elle manque. */
function fonction(nom) {
  const m = charger();
  return m && typeof m[nom] === 'function' ? m[nom] : null;
}

/** Appel protégé : rend une promesse qui ne rejette jamais (`repli` en cas d'erreur). */
function appeler(nom, args, repli) {
  try {
    const f = fonction(nom);
    if (!f) return Promise.resolve(repli);
    return Promise.resolve(f(...args)).catch(() => repli);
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
/** Remet le refus d'une recette tel qu'il était (`avant` = entrée d'avant, null = aucun refus) : « Annuler ». */
export const annulerRefus = (id, avant) =>
  id ? appeler('annulerRefus', [id, avant || null], false) : Promise.resolve(false);
// Goûts relus du disque d'abord (une fois) : la liste n'est jamais vide par simple retard de chargement.
export const listeRefusDefinitifs = () =>
  appeler('chargerGouts', [], null)
    .then(() => appeler('listeRefusDefinitifs', [], []))
    .then((v) => (Array.isArray(v) ? v : []));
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
/** Duel fermé sans choix : la paire ne revient pas tout de suite. */
export const passerDuel = (aId, bId) =>
  aId && bId && aId !== bId ? appeler('passerDuel', [aId, bId], false) : Promise.resolve(false);

/** Pour les tests : force un moteur (null = le vrai moteur). */
export function _moteurPourTests(m) {
  moteur = m;
}
