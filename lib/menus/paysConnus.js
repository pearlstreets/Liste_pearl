// Plats les plus connus de chaque pays, du plus connu au moins connu (paysConnusDonnees.js) : ils passent en premier
// dans la cuisine locale. Une recette écrite à la main n'a pas de pays : elle compte pour ceux dont elle est un classique.
import { CONNUS, VRAI_PAYS } from './paysConnusDonnees';
import { classiqueDe } from './variantes';

const rangs = new Map();
function rangsDe(pays) {
  let m = rangs.get(pays);
  if (!m) {
    m = new Map();
    for (const liste of (CONNUS[pays] || '').split('|'))
      liste.split(' ').forEach((id, i) => {
        if (id && !m.has(id)) m.set(id, i);
      });
    rangs.set(pays, m);
  }
  return m;
}

/** Vrai pays d'une recette rangée sous un pays voisin dans le catalogue, sinon null. */
export const vraiPays = (id) => VRAI_PAYS[id] || null;

/** Identifiants rangés ailleurs dans le catalogue : [[identifiant, vrai pays]]. */
export const deplacees = () => Object.entries(VRAI_PAYS);

/** Cette recette écrite à la main est-elle un classique de ce pays ? */
export const estClassique = (pays, id) => rangsDe(pays).has(id) || rangsDe(pays).has(classiqueDe(id));

/** Références d'une recherche (searchCatalog : case, ou legacy[-v - 1]), plats connus du pays d'abord ; le reste suit
 *  dans l'ordre reçu. idDe(case) -> identifiant. */
export function connusEnPremier(refs, legacy, pays, idDe) {
  const m = rangsDe(pays);
  const connus = [];
  const autres = [];
  for (const v of refs) {
    const r = v < 0 ? legacy[-v - 1] : null;
    const id = v < 0 ? r && r.id : idDe(v);
    const rang = m.has(id) ? m.get(id) : m.get(classiqueDe(id)); // version halal ou casher : rang du plat
    if (rang === undefined) autres.push(v);
    else connus.push([rang, v]);
  }
  connus.sort((a, b) => a[0] - b[0]);
  return [...connus.map((x) => x[1]), ...autres];
}
