// Écran de cuisine (préparation, étapes, fin) : calculs purs, sans React ni module natif.
// Ingrédients d'une étape, « À prévoir » avant de commencer, sens du glissé (droite à gauche compris),
// élan de fin (repas fait maison n°, semaines d'affilée, prochain palier).
import { totalFaitsMaison, semainesDAffilee, prochainPalierRepas } from './menusElan';

const arr = (v) => (Array.isArray(v) ? v : []);
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const positif = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Clés d'ingrédients citées par chaque étape d'origine : { [src]: [clé, ...] } (plan de cookPlan). */
export function clesParEtape(tasks) {
  const out = {};
  for (const x of arr(tasks)) {
    if (!estObjet(x) || !Number.isInteger(x.src) || x.src < 0) continue;
    const l = out[x.src] || (out[x.src] = []);
    for (const k of arr(x.keys)) if (typeof k === 'string' && k && !l.includes(k)) l.push(k);
  }
  return out;
}

/**
 * Lignes d'ingrédients (scaleIngredients) des clés données, dans l'ordre des clés, sans doublon. Un ingrédient
 * remplacé (`remplace` : sa clé d'origine) répond à la clé d'origine, celle que portent les étapes.
 */
export function lignesDeCles(keys, lines) {
  const l = arr(lines).filter((x) => estObjet(x) && typeof x.key === 'string');
  const vues = new Set();
  const out = [];
  for (const k of arr(keys)) {
    if (vues.has(k)) continue;
    const ligne = l.find((x) => (x.remplace || x.key) === k);
    if (ligne) {
      vues.add(k);
      out.push(ligne);
    }
  }
  return out;
}

// Lettre (toute écriture à casse, donc latin, grec, cyrillique) : les autres écritures n'ont pas de limite de mot.
const lettre = (ch) => !!ch && ch.toLowerCase() !== ch.toUpperCase();
// Terminaisons admises après un nom court (pluriels, déclinaisons, article suédois) : « lait » n'est pas « laitue ».
const FINALES = ['', 's', 'x', 'es', 'n', 'en', 'e', 'er', 'eren', 'et', 'i', 'а', 'у', 'е', 'м', 'ом', 'ы'];
const NOM_COURT = 4;

/**
 * Le texte cite-t-il ce nom, au début d'un mot ? « œuf » n'est pas dans « bœuf ». Un nom long peut être suivi
 * de lettres (« Zitronensaft », « уксусом »), un nom court seulement d'une terminaison connue.
 */
export function citeMot(texte, nom) {
  if (!nom) return false;
  for (let i = texte.indexOf(nom); i >= 0; i = texte.indexOf(nom, i + 1)) {
    if (!lettre(nom[0])) return true;
    if (lettre(texte[i - 1])) continue;
    if (nom.length > NOM_COURT) return true;
    let j = i + nom.length;
    while (j < texte.length && lettre(texte[j])) j++;
    if (FINALES.includes(texte.slice(i + nom.length, j))) return true;
  }
  return false;
}

/**
 * Remplacements à rappeler par étape : le texte d'une étape cite l'ingrédient d'origine, on dit lequel prendre.
 * lines : lignes avec `remplace` ; cles : { [étape]: [clé d'origine] } ; nom(clé) : nom affiché. Une étape est
 * concernée si le plan y a trouvé la clé ou si son texte contient le nom. Jamais retrouvé : rappelé à la
 * première étape, pour que rien ne se perde. -> { [étape]: [{ de, par }] }
 */
export function remplacementsParEtape(lines, steps, cles, nom) {
  const out = {};
  const textes = arr(steps).map((s) => String(s || '').toLowerCase());
  if (!textes.length) return out;
  const c = estObjet(cles) ? cles : {};
  const nomDe = (k) => String((typeof nom === 'function' && k && nom(k)) || '').toLowerCase();
  const noms = arr(lines).map((l) => (estObjet(l) ? nomDe(l.remplace || l.key) : ''));
  for (const l of arr(lines)) {
    if (!estObjet(l) || !l.remplace || l.remplace === l.key) continue;
    const n = nomDe(l.remplace);
    // « lait de coco » n'est pas du lait : les noms plus longs des autres ingrédients sont retirés du texte
    const longs = noms.filter((x) => n && x.length > n.length && x.includes(n));
    const cite = (x) => n.length > 1 && citeMot(longs.reduce((s, y) => s.split(y).join(' '), x), n);
    const ou = textes
      .map((x, i) => (arr(c[i]).includes(l.remplace) || cite(x) ? i : -1))
      .filter((i) => i >= 0);
    for (const i of ou.length ? ou : [0])
      (out[i] || (out[i] = [])).push({ de: l.remplace, par: l.key });
  }
  return out;
}

/**
 * À prévoir avant de commencer, d'après la recette : four (avec sa température), feu, temps de repos,
 * minuteurs. -> [{ cle: 'four'|'feu'|'repos'|'minuteur', temp? , min? }], au plus une fois chacun.
 */
export function aPrevoir(recipe) {
  const r = estObjet(recipe) ? recipe : {};
  const kinds = estObjet(r.stepKinds) ? Object.values(r.stepKinds) : [];
  const timers = estObjet(r.stepTimers) ? r.stepTimers : {};
  const out = [];
  const temp = positif(r.ovenTempC);
  if (temp || kinds.includes('four'))
    out.push(temp ? { cle: 'four', temp: Math.round(temp) } : { cle: 'four' });
  if (kinds.includes('feu')) out.push({ cle: 'feu' });
  // repos : la somme des étapes de repos minutées, sinon seulement signalé
  let repos = 0;
  if (estObjet(r.stepKinds))
    for (const [i, k] of Object.entries(r.stepKinds))
      if (k === 'repos') repos += positif(timers[i]);
  if (kinds.includes('repos'))
    out.push(repos >= 60 ? { cle: 'repos', min: Math.round(repos / 60) } : { cle: 'repos' });
  if (Object.values(timers).some((v) => positif(v) > 0)) out.push({ cle: 'minuteur' });
  return out;
}

/**
 * Sens d'un glissé horizontal : 1 = étape suivante, -1 = précédente, 0 = rien.
 * En gauche à droite, glisser vers la gauche (dx < 0) avance ; en droite à gauche, l'inverse.
 * Un geste court mais vif (vx) compte aussi.
 */
export function sensGlisse(dx, vx = 0, rtl = false, seuil = 60) {
  const d = Number(dx) || 0;
  const v = Number(vx) || 0;
  let s = 0;
  if (d <= -seuil || (d < -20 && v < -0.5)) s = 1;
  else if (d >= seuil || (d > 20 && v > 0.5)) s = -1;
  return rtl ? -s : s;
}

/** Le geste est-il horizontal (et pas un défilement vertical) ? */
export function gesteHorizontal(dx, dy) {
  const x = Math.abs(Number(dx) || 0);
  const y = Math.abs(Number(dy) || 0);
  return x > 12 && x > y * 1.5;
}

/**
 * Élan de fin de recette. ajout : ce repas sera compté en terminant (repas du plan coché « Mangé »).
 * -> { n: repas fait maison n°, semaines: semaines d'affilée (≥ 2 seulement, sinon 0), prochain: { palier, reste } | null }
 */
export function elanFin(suivi, today, ajout = false) {
  let total = 0;
  let semaines = 0;
  try {
    total = totalFaitsMaison(suivi) + (ajout ? 1 : 0);
  } catch {
    total = ajout ? 1 : 0;
  }
  try {
    semaines = semainesDAffilee(suivi, today);
  } catch {
    semaines = 0;
  }
  return {
    n: total,
    semaines: semaines >= 2 ? semaines : 0,
    prochain: total > 0 ? prochainPalierRepas(total) : null,
  };
}

/** Progression 0..1, bornée (barre du haut). */
export function progression(fait, total) {
  const t = Number(total) || 0;
  if (t <= 0) return 0;
  return Math.max(0, Math.min(1, (Number(fait) || 0) / t));
}

/** Durée affichée d'une recette, en minutes (0 si inconnue). */
export function dureeRecette(recipe) {
  return estObjet(recipe) ? Math.round(positif(recipe.timeMin)) : 0;
}

/** Vignettes d'ingrédients d'une étape montrées en grand au plus ; le reste devient « + N ». */
export const VIGNETTES_MAX = 6;

/**
 * Taille des vignettes selon leur nombre et la largeur de la carte. max : plafond (128, moins si la place manque).
 * -> { colonnes, taille, cellule } : cellule, largeur laissée au nom (84 si la place existe, même sous une petite photo)
 */
export function tailleVignettes(n, largeur, max = 128, ecart = 12) {
  const nb = Math.max(1, Math.min(VIGNETTES_MAX, Math.round(Number(n)) || 1));
  const l = Math.max(0, Number(largeur) || 0);
  const colonnes = nb <= 3 ? nb : nb === 4 && l < 300 ? 2 : nb === 4 ? 4 : 3;
  const place = Math.floor((l - ecart * (colonnes - 1)) / colonnes);
  const taille = Math.max(44, Math.min(max, place || max));
  return { colonnes, taille, cellule: Math.max(taille, Math.min(84, place)) };
}

// Assaisonnements et bases : ils ne nomment pas une cuisson (« Sel », « Beurre » en cours).
const BASES =
  /^(sel|poivre|huile|eau|beurre|ail|sucre|farine|vinaigre|bouillon|epices?|herbes?|thym|laurier|persil|levure|cube)(-|_|$)/;

/** Ingrédients qui nomment une cuisson en court (« Poulet ») : deux au plus, sans les assaisonnements. */
export function clesNomCuisson(keys) {
  return arr(keys)
    .filter((k) => typeof k === 'string' && k && !BASES.test(k))
    .slice(0, 2);
}

/** Part encore à faire d'une cuisson ou d'un minuteur, 0..1 (l'anneau se vide). */
export function partRestante(reste, total) {
  const t = positif(total);
  return t ? Math.max(0, Math.min(1, positif(reste) / t)) : 0;
}
