// Section Muscu : choix du lieu (salle, maison, extérieur, les deux) avec son coût, temps total par semaine,
// repère de délai prudent, matériel souhaité et matériel manquant (recherche dans le catalogue Pearl).
// Module pur : aucun React, aucun stockage, jamais d'exception.
//
// Préférences (clé AsyncStorage à part MENUS_MUSCU_SPORT, la fiche MENUS_MUSCU reste inchangée) :
// { lieu: 'exterieur' | null, souhaite: [codes de WANT_ITEMS] }. L'extérieur est enregistré dans la fiche
// comme « maison » (poids du corps et petit matériel apporté) : rien ne change pour le programme.
import { estObjet, arr } from './util';
import { buildProgram, estimateMinutes } from './muscuTraining';

export const SPORT_KEY = 'MENUS_MUSCU_SPORT';

/** Lieux proposés au choix, dans l'ordre d'affichage. */
export const LIEUX = ['salle', 'maison', 'exterieur', 'mixte'];
/** Coût de chaque lieu : la salle demande un abonnement, la maison et l'extérieur sont gratuits. */
export const COUT_LIEU = {
  salle: 'payant',
  maison: 'gratuit',
  exterieur: 'gratuit',
  mixte: 'payant',
};

/** Matériel qu'on peut souhaiter (et chercher dans le catalogue). */
export const WANT_ITEMS = ['corde', 'traction', 'halteres', 'elastiques', 'tapis', 'kettlebell'];

/** Mots-clés de recherche en français (le catalogue est surtout rédigé en français). */
export const MOTS_CLES_FR = {
  corde: ['corde à sauter', 'corde a sauter'],
  traction: ['barre de traction', 'barre traction', 'barre de porte'],
  halteres: ['haltère', 'haltere', 'halteres'],
  elastiques: [
    'élastique de musculation',
    'bande élastique',
    'élastique fitness',
    'bandes de résistance',
  ],
  tapis: ['tapis de sol', 'tapis de yoga', 'tapis de gym', 'tapis fitness'],
  kettlebell: ['kettlebell'],
};

export function defaultSport() {
  return { lieu: null, souhaite: [] };
}

/** Préférences assainies (format inconnu = valeurs par défaut). */
export function cleanSport(v) {
  if (!estObjet(v)) return defaultSport();
  return {
    lieu: v.lieu === 'exterieur' ? 'exterieur' : null,
    souhaite: arr(v.souhaite).filter((x, i, a) => WANT_ITEMS.includes(x) && a.indexOf(x) === i),
  };
}

/** Lieu affiché : l'extérieur se lit dans les préférences quand la fiche dit « maison ». */
export function lieuAffiche(place, sport) {
  const s = cleanSport(sport);
  if (place === 'maison' && s.lieu === 'exterieur') return 'exterieur';
  return LIEUX.includes(place) ? place : 'salle';
}

/** Lieu choisi : { place } pour la fiche et { lieu } pour les préférences. */
export function choisirLieu(lieu) {
  if (lieu === 'exterieur') return { place: 'maison', lieu: 'exterieur' };
  return { place: LIEUX.includes(lieu) ? lieu : 'salle', lieu: null };
}

/**
 * Temps d'entraînement par semaine d'après le programme qui serait généré :
 * { seances, parSeance (min, moyenne arrondie à 5), total (min) }.
 */
export function tempsParSemaine({
  days = 3,
  place = 'salle',
  level = 'debutant',
  goal = 'masse',
  focus = [],
  trainMin = null,
  owned = null,
  gymDays = 1,
  activite = 'muscu',
} = {}) {
  try {
    const p = buildProgram({ days, place, level, goal, focus, trainMin, owned, gymDays, activite });
    const mins = p.days.map((d) => estimateMinutes(d));
    const total = mins.reduce((a, b) => a + b, 0);
    const seances = mins.length;
    return { seances, parSeance: seances ? Math.round(total / seances / 5) * 5 : 0, total };
  } catch {
    return { seances: 0, parSeance: 0, total: 0 };
  }
}

/** Durée en heures et minutes : { h, min }. */
export function heuresMinutes(totalMin) {
  const n = Math.max(0, Math.round(Number(totalMin) || 0));
  return { h: Math.floor(n / 60), min: n % 60 };
}

// Repères courants en semaines, selon le niveau (plus on est avancé, plus les progrès sont lents).
const DELAIS = {
  debutant: { force: [3, 4], visible: [6, 8] },
  intermediaire: { force: [4, 6], visible: [8, 12] },
  avance: { force: [6, 8], visible: [10, 16] },
};

/**
 * Repère de délai prudent : { force: [min, max], visible: [min, max] | null } en semaines, avec un entraînement
 * régulier. La recomposition se voit plus lentement (+2 semaines) ; le maintien n'a pas de changement visible
 * attendu (visible null).
 */
export function delaiProgres({ level = 'debutant', goal = 'masse' } = {}) {
  const base = DELAIS[level] || DELAIS.debutant;
  const force = [...base.force];
  if (goal === 'maintien') return { force, visible: null };
  const plus = goal === 'recompo' ? 2 : 0;
  return { force, visible: [base.visible[0] + plus, base.visible[1] + plus] };
}

/** Matériel possédé (codes de WANT_ITEMS) d'après l'inventaire de la maison de la fiche. */
export function materielPossede(home) {
  const h = estObjet(home) ? home : {};
  const items = arr(h.items);
  const out = new Set();
  // Comme ownedAt (muscuSetup) : des haltères fixes sans aucun poids renseigné ne comptent pas.
  if (h.halteres === 'disques' || (h.halteres === 'fixes' && arr(h.fixes).length))
    out.add('halteres');
  if (arr(h.kettlebells).length) out.add('kettlebell');
  ['corde', 'traction', 'elastiques', 'tapis'].forEach((x) => {
    if (items.includes(x)) out.add(x);
  });
  return out;
}

/**
 * Matériel utile au programme hors salle : de quoi tirer (barre de traction ou élastiques) et un tapis.
 * En salle, rien (tout est sur place).
 */
export function materielUtile(place) {
  if (place === 'salle') return [];
  return ['traction', 'elastiques', 'tapis'];
}

/** Matériel manquant : souhaité ou utile, non possédé, dans l'ordre de WANT_ITEMS. */
export function materielManquant({ place = 'salle', home = null, souhaite = [] } = {}) {
  const owned = materielPossede(home);
  const voulu = new Set([...arr(souhaite), ...materielUtile(place)]);
  return WANT_ITEMS.filter((x) => voulu.has(x) && !owned.has(x));
}

/** Texte sans accents, en minuscules (comparaison des mots-clés). */
export const normaliser = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Mots-clés d'un article : ceux de la langue (liste séparée par des virgules) puis le français. */
export function motsCles(item, traduits = '') {
  const loc = String(traduits || '')
    .split(',')
    .map(normaliser)
    .filter((x) => x.length >= 3);
  const fr = (MOTS_CLES_FR[item] || []).map(normaliser);
  return [...loc, ...fr].filter((x, i, a) => a.indexOf(x) === i);
}

/**
 * Produits du catalogue mis à plat : [{ id, name, price, image, shopId, shopName, options, surPlaceSeul }].
 * Accepte les boutiques de l'onglet Boutiques ({ id, name, products: [...] }) et les produits bruts de
 * l'API ({ id, productname | name, price, company | company_id }).
 */
export function aplatirCatalogue(boutiques, bruts = []) {
  const out = [];
  for (const b of arr(boutiques)) {
    if (!estObjet(b)) continue;
    for (const p of arr(b.products)) {
      if (!estObjet(p) || p.id == null) continue;
      out.push({ ...p, shopId: b.id, shopName: b.name || '' });
    }
  }
  for (const p of arr(bruts)) {
    if (!estObjet(p) || p.id == null) continue;
    const shopId = p.company_id ?? (estObjet(p.company) ? p.company.id : p.company);
    if (shopId == null) continue;
    out.push({
      id: p.id,
      name: p.productname || p.name || '',
      price: Number(p.promotional_price) > 0 ? Number(p.promotional_price) : Number(p.price) || 0,
      image: typeof p.image === 'string' ? p.image : arr(p.image)[0] || '',
      shopId,
      shopName: p.company_name || (estObjet(p.company) ? p.company.companyName || '' : ''),
    });
  }
  return out;
}

/**
 * Produit le moins cher dont le nom contient un des mots-clés (prix positif, achetable en ligne), ou null.
 * Un produit à plusieurs options sans choix d'office (options connues) est écarté.
 */
export function meilleurProduit(produits, mots, choixOption = null) {
  const cles = arr(mots).map(normaliser).filter(Boolean);
  if (!cles.length) return null;
  let best = null;
  const vus = new Set();
  for (const p of arr(produits)) {
    if (!estObjet(p) || p.surPlaceSeul) continue;
    const prix = Number(p.price);
    if (!(prix > 0)) continue;
    const cle = `${p.shopId}:${p.id}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const nom = normaliser(p.name);
    if (!cles.some((k) => nom.includes(k))) continue;
    const opts = estObjet(p.options) && Array.isArray(p.options.options) ? p.options.options : [];
    if (opts.length && choixOption && !choixOption(opts)) continue;
    if (!best || prix < Number(best.price)) best = p;
  }
  return best;
}

/* ------------------------------------------ corps cliquable ------------------------------------------ */

export const MAX_FOCUS_CORPS = 4;

// Corps cliquable : repère de dessin 180 x 380. Zones : [muscle, x, y, largeur, hauteur, rayon].
export const CORPS_W = 180;
export const CORPS_H = 380;
export const SILHOUETTE = [
  // silhouette neutre (non cliquable)
  [76, 6, 28, 40, 14], // tête
  [81, 42, 18, 18, 6], // cou
  [50, 56, 80, 132, 24], // tronc
  [28, 62, 22, 140, 11], // bras gauche
  [130, 62, 22, 140, 11], // bras droit
  [26, 196, 22, 22, 11], // main gauche
  [132, 196, 22, 22, 11], // main droite
  [50, 180, 39, 186, 16], // jambe gauche
  [91, 180, 39, 186, 16], // jambe droite
];
export const ZONES = {
  face: [
    ['epaules', 30, 58, 30, 26, 13],
    ['epaules', 120, 58, 30, 26, 13],
    ['pectoraux', 58, 68, 31, 32, 12],
    ['pectoraux', 91, 68, 31, 32, 12],
    ['biceps', 30, 88, 18, 44, 9],
    ['biceps', 132, 88, 18, 44, 9],
    ['avant-bras', 29, 138, 19, 54, 9],
    ['avant-bras', 132, 138, 19, 54, 9],
    ['abdos', 76, 106, 28, 70, 9],
    ['obliques', 57, 108, 17, 60, 8],
    ['obliques', 106, 108, 17, 60, 8],
    ['quadriceps', 52, 194, 25, 96, 12],
    ['quadriceps', 103, 194, 25, 96, 12],
    ['adducteurs', 78, 198, 11, 62, 6],
    ['adducteurs', 91, 198, 11, 62, 6],
    ['mollets', 54, 300, 22, 56, 11],
    ['mollets', 104, 300, 22, 56, 11],
  ],
  dos: [
    ['trapezes', 64, 50, 52, 24, 12],
    ['epaules', 30, 60, 30, 26, 13],
    ['epaules', 120, 60, 30, 26, 13],
    ['dos', 56, 76, 32, 58, 13],
    ['dos', 92, 76, 32, 58, 13],
    ['triceps', 30, 88, 18, 46, 9],
    ['triceps', 132, 88, 18, 46, 9],
    ['avant-bras', 29, 140, 19, 52, 9],
    ['avant-bras', 132, 140, 19, 52, 9],
    ['lombaires', 66, 138, 48, 36, 11],
    ['fessiers', 52, 180, 36, 38, 17],
    ['fessiers', 92, 180, 36, 38, 17],
    ['ischios', 53, 222, 33, 70, 13],
    ['ischios', 94, 222, 33, 70, 13],
    ['mollets', 54, 298, 27, 58, 12],
    ['mollets', 99, 298, 27, 58, 12],
  ],
};

/** Muscles d'une face, sans doublon (ordre de lecture). */
export const musclesDe = (face) =>
  (ZONES[face] || []).map((z) => z[0]).filter((m, i, a) => a.indexOf(m) === i);

/** Nouvelle liste après un appui sur un muscle : retiré s'il y est, ajouté s'il reste de la place. */
export function basculerMuscle(liste, muscle, max = MAX_FOCUS_CORPS) {
  const cur = Array.isArray(liste) ? liste.filter((x, i, a) => a.indexOf(x) === i) : [];
  if (cur.includes(muscle)) return cur.filter((x) => x !== muscle);
  if (cur.length >= max) return cur;
  return [...cur, muscle];
}
