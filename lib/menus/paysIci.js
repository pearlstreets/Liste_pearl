// Pays où se trouve la personne, sans rien demander : le fuseau horaire du téléphone suit l'endroit où il est ;
// à défaut la région réglée, puis la langue de l'app. Et les repas d'un pays (matin, midi et soir, dessert).
import { ZONES, VOISINS, CODES, NOMS } from './paysDonnees';

const codes = CODES.split(' ');
let fuseaux = null;
function paysDuFuseau(zone) {
  if (!fuseaux) {
    fuseaux = new Map();
    for (const ligne of ZONES) {
      const [code, ...blocs] = ligne.split(' ');
      for (const b of blocs) {
        const i = b.indexOf('/');
        for (const ville of b.slice(i + 1).split(',')) fuseaux.set(i ? `${b.slice(0, i)}/${ville}` : ville, code);
      }
    }
  }
  return fuseaux.get(zone) || null;
}

/** Code d'un pays qui a des recettes (celui donné, ou la cuisine la plus proche), sinon null. */
export function paysConnu(code) {
  const c = String(code || '').toLowerCase();
  if (codes.includes(c)) return c;
  return VOISINS[c] || null;
}

const PAYS_LANGUE = { en: 'gb', zh: 'cn', ja: 'jp', ar: 'ma', sv: 'se' };

/** Pays d'après { fuseau, region, langue } : le premier connu, sinon la France. Pur. */
export function choisirPays({ fuseau, region, langue } = {}) {
  const l = String(langue || '').toLowerCase().split(/[-_]/)[0];
  return paysDuFuseau(String(fuseau || '')) || paysConnu(region) || paysConnu(PAYS_LANGUE[l] || l) || 'fr';
}

/** Pays où se trouve le téléphone maintenant. */
export function paysIci(langue) {
  let fuseau = '';
  let region = '';
  try {
    fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    /* fuseau inconnu : la région */
  }
  try {
    const [l] = require('expo-localization').getLocales();
    region = l && l.regionCode;
  } catch {
    /* région inconnue : la langue */
  }
  return choisirPays({ fuseau, region, langue });
}

const listes = {};
/** Nom du pays dans la langue de l'app. */
export function nomPays(code, langue) {
  const l = NOMS[langue] ? langue : 'en';
  if (!listes[l]) listes[l] = NOMS[l].split('|');
  return listes[l][codes.indexOf(code)] || String(code || '').toUpperCase();
}

/** Repas proposés pour un pays, et les groupes de recettes de chacun (groups.js). */
export const REPAS_PAYS = {
  matin: ['petit-dejeuner'],
  plat: ['viandes', 'poissons', 'vegetarien', 'pates-riz', 'soupes', 'salades', 'tartes-pizzas'],
  dessert: ['desserts', 'gateaux', 'fruits'],
};

/** Repas mis en avant selon l'heure : petit-déjeuner le matin, dessert au goûter, sinon midi et soir. */
export function repasDeLHeure(heure) {
  if (heure >= 5 && heure < 11) return 'matin';
  return heure >= 15 && heure < 17 ? 'dessert' : 'plat';
}
