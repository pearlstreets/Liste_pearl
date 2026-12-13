// « Le faire moi-même » ou « L'acheter tout fait » : pains, gâteaux, viennoiseries, tartes sucrées et
// biscuits. Acheter tout fait = l'article part dans Ma Liste, puis la commande se fait sur le site public
// de l'enseigne choisie (recherche, drive et retrait, livraison) ou au magasin le plus proche.
// Enseignes favorites (plusieurs) : en tête de la liste, gardées sur l'appareil.
// Aucun prix inventé, aucun compte chez l'enseigne : seuls des liens publics gratuits, affiliés uniquement
// si l'affiliation est allumée (lib/menus/enseignes.js, éteinte par défaut).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { ENSEIGNES, enseigneById, withAffiliate, storeMapUrl } from './enseignes';
import { groupOfRecipe } from './groups';
import { addToList } from './listBridge';
import { estObjet } from './util';

export const FAVORIS_KEY = 'menus.enseignes.favoris';
const FAVORITE_KEY = 'menus.enseigne.favorite'; // enseigne favorite unique (enseigneFavorite.js)

const sansAccents = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// Viennoiseries et pâtisseries de boulangerie qu'aucun groupe ne range à part (souvent en petit-déjeuner).
const VIENNOISERIE =
  /\b(croissants?|pains? au chocolat|chocolatines?|pains? aux raisins|chaussons? aux pommes|chaussons?|kouign[ -]?amann|viennoiseries?|brioches?|briochettes?|pains? au lait|pains? suisses?|danish|cinnamon rolls?|kanelbullar|kardemummabullar|cornetti|cornetto|ensaimadas?|medialunas?|conchas?|pastel(?:es)? de nata|pasteis de nata|beignets?|donuts?|bagels?|muffins?|scones?|madeleines?|gaufres?|crepes?)\b/;

/** La recette est-elle un pain, un gâteau, une viennoiserie (etc.) qu'on peut aussi acheter tout fait ? */
export function estAchetable(recipe, titreFr) {
  if (!estObjet(recipe)) return false;
  if (recipe.course === 'boisson') return false;
  let g = null;
  try {
    g = groupOfRecipe(recipe);
  } catch {
    g = null;
  }
  if (g === 'pains' || g === 'gateaux') return true;
  // un plat (baozi au porc, beignets de crevettes…) ne s'achète pas en boulangerie
  if (recipe.course === 'plat') return false;
  return VIENNOISERIE.test(sansAccents(titreFr));
}

/**
 * Nom court à chercher chez l'enseigne et à écrire dans Ma Liste : le titre jusqu'à la première
 * virgule, parenthèse ou deux-points (« Baguette tradition, levain » devient « Baguette tradition »).
 */
export function termeAchat(titre) {
  const t = String(titre || '')
    .split(/\s*[,(:;（，：]\s*/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= 48) return t;
  const cut = t.slice(0, 48);
  const sp = cut.lastIndexOf(' ');
  return (sp > 20 ? cut.slice(0, sp) : cut).trim();
}

/* ------------------------------------ favoris ------------------------------------ */

const listeners = new Set();

/** Prévenu à chaque changement des favoris (les feuilles ouvertes restent d'accord). */
export function onFavorisChange(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function propres(v) {
  const out = [];
  for (const id of Array.isArray(v) ? v : []) {
    if (typeof id === 'string' && enseigneById(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * Favoris enregistrés. Jamais choisis : l'enseigne favorite unique de Courses (si elle existe) en
 * devient le premier, rien n'est perdu. Ne lève jamais.
 */
export async function chargerFavoris(storage = AsyncStorage) {
  try {
    const raw = await storage.getItem(FAVORIS_KEY);
    if (raw) return propres(JSON.parse(raw));
  } catch {}
  try {
    const f = JSON.parse((await storage.getItem(FAVORITE_KEY)) || 'null');
    if (f && typeof f.id === 'string' && enseigneById(f.id)) return [f.id];
  } catch {}
  return [];
}

/** Ajoute ou retire une enseigne des favoris ; rend la nouvelle liste. Ne lève jamais. */
export async function basculerFavori(id, actuels, storage = AsyncStorage) {
  const base = propres(actuels);
  const next = base.includes(id) ? base.filter((x) => x !== id) : propres([...base, id]);
  try {
    await storage.setItem(FAVORIS_KEY, JSON.stringify(next));
  } catch {}
  for (const fn of Array.from(listeners)) {
    try {
      fn(next);
    } catch {}
  }
  return next;
}

/** Enseignes, favorites d'abord (dans l'ordre où elles ont été choisies), puis les autres. */
export function enseignesTriees(favoris) {
  const f = propres(favoris);
  return [...f.map((id) => enseigneById(id)), ...ENSEIGNES.filter((e) => !f.includes(e.id))];
}

/* ------------------------------------ liens ------------------------------------ */

/**
 * Liens publics d'une enseigne pour un article : { chercher, drive, livraison, magasin } (null quand
 * l'enseigne ne le propose pas). Recherche, drive et livraison passent par withAffiliate (inchangés
 * tant que l'affiliation est éteinte) ; magasin = itinéraire vers le plus proche.
 */
export function liensEnseigne(enseigne, terme) {
  const e = typeof enseigne === 'string' ? enseigneById(enseigne) : enseigne;
  if (!e) return { chercher: null, drive: null, livraison: null, magasin: null };
  const urls = estObjet(e.urls) ? e.urls : {};
  const mot = String(terme || '').trim();
  let chercher = null;
  try {
    chercher = e.search && mot ? e.search(mot) : null;
  } catch {
    chercher = null;
  }
  return {
    chercher: chercher ? withAffiliate(e.id, chercher) : null,
    drive: e.modes.includes('drive') && urls.drive ? withAffiliate(e.id, urls.drive) : null,
    livraison:
      e.modes.includes('livraison') && urls.livraison ? withAffiliate(e.id, urls.livraison) : null,
    magasin: storeMapUrl(e.id),
  };
}

/* ------------------------------------ Ma Liste ------------------------------------ */

/**
 * Ajoute l'article tout fait à Ma Liste (liste active), 1 pièce par défaut ; un article du même nom
 * déjà présent voit sa quantité augmenter. Rend le statut d'addToList ('ok', 'refused_shared'…).
 */
export async function ajouterToutFait(recetteId, nom, qty = 1) {
  const name = String(nom || '').trim();
  if (!name) return 'empty';
  try {
    const r = await addToList(
      null,
      [{ key: `tout-fait-${recetteId}`, qty: Math.max(1, qty), unit: 'u' }],
      {
        nameOf: () => name,
        force: true,
        fingerprint: `tout-fait-${recetteId}-${Date.now()}`,
      }
    );
    if (r.status === 'ok') {
      try {
        DeviceEventEmitter.emit('LISTS_UPDATED');
      } catch {}
    }
    return r.status;
  } catch {
    return 'error';
  }
}
