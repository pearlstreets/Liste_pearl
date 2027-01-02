// Fusion d'articles dans Ma Liste (saisie au clavier, photo lue par le Scan) :
// même nom (sans tenir compte des majuscules) et même unité, les quantités
// s'additionnent ; sinon l'article est ajouté, sélectionné et non barré.
// Article déjà acheté (barré) : il revient à acheter avec la seule quantité demandée.
// Renvoie une NOUVELLE liste, `prev` n'est pas modifiée.
// Un nouvel article prend une majuscule initiale (« tomates » -> « Tomates »), comme les
// autres ; les articles déjà dans la liste ne sont jamais réécrits.
export function majusculeInitiale(nom) {
  const s = String(nom == null ? '' : nom);
  const i = s.search(/\S/);
  if (i < 0) return s;
  const c = s.charAt(i);
  const haut = c.toLocaleUpperCase();
  // Déjà en majuscule, sans casse (chiffre, écritures sans majuscule) ou mot du type
  // « iPhone » (2e lettre en majuscule) : laissé tel quel.
  if (haut === c || haut.length !== 1) return s;
  const suivant = s.charAt(i + 1);
  if (suivant && suivant !== suivant.toLocaleLowerCase()) return s;
  return s.slice(0, i) + haut + s.slice(i + 1);
}

// Nom comparable entre deux articles : sans majuscules, accents ni espaces en trop, et chaque
// mot de plus de 3 lettres sans son « s » ou « x » final (« Tomates » = « tomate »,
// « Crème » = « creme »). Un « é » final reste distinct (« Pâté » n'est pas « Pâtes »).
// Nom absent : chaîne vide, jamais d'erreur.
const E_FINAL = '\u0001';
export function nomComparable(nom) {
  return String(nom == null ? '' : nom)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((m) => (m.length > 3 && /[a-z\u00e0-\u00ff][sx]$/.test(m) ? m.slice(0, -1) : m))
    .map((m) => m.replace(/é$/, E_FINAL))
    .join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .split(E_FINAL)
    .join('é');
}

// Précision facultative d'un article (« demi-écrémé ») : une ligne, rognée, 60 caractères au plus. '' si vide.
// Gardée à part du nom : elle n'entre jamais dans la comparaison, la recherche ni la traduction.
export const MAX_PRECISION = 60;
export const precisionPropre = (v) =>
  typeof v === 'string' ? Array.from(v.replace(/\s+/g, ' ').trim()).slice(0, MAX_PRECISION).join('').trim() : '';
// Article sans précision : celle de l'autre exemplaire du même article est gardée.
export const avecPrecisionDe = (it, autre) =>
  !precisionPropre(it.precision) && precisionPropre(autre && autre.precision) ? { ...it, precision: autre.precision } : it;

// Essentiel ajouté en un geste : clé et nom français gardés (lib/nomArticle.js).
const champsEssentiel = (p) =>
  p.essentiel && p.matchFor === p.name
    ? { essentiel: p.essentiel, matchNames: p.matchNames, matchFor: majusculeInitiale(p.name) }
    : {};

export function fusionnerArticles(prev, ajouts) {
  const base = [...(Array.isArray(prev) ? prev : [])];
  for (const p of ajouts || []) {
    if (!p || typeof p !== 'object') continue;
    const cle = nomComparable(p.name);
    const meme = (b) => !!b && typeof b === 'object' && nomComparable(b.name) === cle && (b.unit || 'u') === (p.unit || 'u');
    const idx = base.findIndex(b => meme(b) && !b.crossed);
    const achete = idx >= 0 ? -1 : base.findIndex(meme);
    if (idx >= 0) base[idx] = { ...base[idx], qty: (base[idx].qty || 1) + p.qty };
    else if (achete >= 0) {
      // Nouvel achat : plus confié à la personne de la fois d'avant.
      const { assigne: _avant, ...reste } = base[achete];
      base[achete] = { ...reste, qty: p.qty, crossed: false, selected: true, crossedAt: Date.now() };
    }
    else base.push({ id: String(Date.now()) + Math.random().toString(36).slice(2), name: majusculeInitiale(p.name), qty: p.qty, unit: p.unit || 'u', crossed: false, selected: true, ...champsEssentiel(p) });
  }
  return base;
}

// Synchro de « Ma liste » avec le serveur (connexion, puis chaque envoi).
// Les articles se retrouvent par id, sinon par nom normalisé (sans majuscules ni espaces
// autour) et unité. `base` = la liste envoyée à la dernière synchro réussie :
//  - base null (première lecture après connexion) : union des deux listes, quantité max ;
//  - sinon, article par article : ajouts des deux côtés gardés, un article supprimé d'un côté
//    depuis la dernière synchro reste supprimé (s'il n'a pas été modifié de l'autre côté),
//    un article modifié des deux côtés est fusionné champ par champ (l'un change la quantité,
//    l'autre le coche ou le confie : les deux restent) ; même champ changé des deux côtés : ici ;
//  - ordre : celui du serveur tant que l'ordre n'a pas été changé ici.
// Renvoie une NOUVELLE liste au même format, les entrées ne sont pas modifiées.
const estArticle = (it) => !!it && typeof it === 'object' && !Array.isArray(it);
const cleArticle = (it) => `${String(it.name || '').trim().toLowerCase()}|${it.unit || 'u'}`;
const qteArticle = (it) => Number(it.qty) || 1;
const pareil = (a, b) =>
  cleArticle(a) === cleArticle(b) &&
  qteArticle(a) === qteArticle(b) &&
  !!a.crossed === !!b.crossed &&
  !!a.selected === !!b.selected &&
  precisionPropre(a.precision) === precisionPropre(b.precision);

// Valeur comparable d'un champ : absent, null et valeur par défaut sont équivalents.
const valeurChamp = (it, k) => {
  if (k === 'qty') return qteArticle(it);
  if (k === 'unit') return it.unit || 'u';
  if (k === 'crossed' || k === 'selected') return !!it[k];
  if (k === 'precision') return precisionPropre(it[k]) || null;
  const v = it[k];
  return v && typeof v === 'object' ? JSON.stringify(v) : v ?? null;
};
const memeChamp = (a, b, k) => valeurChamp(a, k) === valeurChamp(b, k);
const cles = (...arts) => new Set(arts.flatMap((a) => Object.keys(a)));

// Article présent ici (l), au serveur (s) et à la dernière synchro (b) : chaque champ changé ici
// garde la valeur d'ici, les autres prennent celle du serveur. L'identifiant local est gardé.
function fusionnerArticle(l, s, b) {
  const out = {};
  const cocheIci = !memeChamp(l, b, 'crossed');
  for (const k of cles(l, s)) {
    if (k === 'id') continue;
    // La date de coche suit toujours l'état coché.
    const ici = k === 'crossedAt' ? cocheIci : !memeChamp(l, b, k);
    const v = ici ? l[k] : s[k];
    if (v !== undefined) out[k] = v;
  }
  if (out.crossed && out.selected) out.selected = false;
  const id = l.id ?? s.id;
  return id === undefined ? out : { id, ...out };
}

/**
 * Vrai si les deux listes disent la même chose : mêmes articles, même ordre, mêmes champs. L'identifiant et
 * la date de coche, propres à chaque appareil, ne comptent pas (sinon deux appareils se renverraient
 * la liste sans fin).
 */
export function memeContenuListe(a, b) {
  const A = Array.isArray(a) ? a : [];
  const B = Array.isArray(b) ? b : [];
  return (
    A.length === B.length &&
    A.every((x, i) => {
      const y = B[i];
      if (!estArticle(x) || !estArticle(y)) return false;
      for (const k of cles(x, y)) if (k !== 'id' && k !== 'crossedAt' && !memeChamp(x, y, k)) return false;
      return true;
    })
  );
}

// `paires` : { it, si, bi } dans l'ordre d'ici. Ordre inchangé ici depuis la dernière synchro : les
// articles prennent l'ordre du serveur, ceux qui n'existent qu'ici restent derrière leur voisin.
function ordonner(paires) {
  let dernier = -1;
  for (const p of paires) {
    if (p.bi < 0 || p.si < 0) continue;
    if (p.bi < dernier) return paires;
    dernier = p.bi;
  }
  const rang = new Map();
  let voisin = -1;
  paires.forEach((p, i) => {
    if (p.si >= 0) voisin = p.si;
    rang.set(p, [p.si >= 0 ? p.si : voisin, p.si >= 0 ? 0 : 1, i]);
  });
  return paires.slice().sort((x, y) => {
    const a = rang.get(x);
    const b = rang.get(y);
    return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  });
}

function trouver(liste, it, pris) {
  if (it.id != null) {
    const i = liste.findIndex((x, k) => !pris.has(k) && x.id != null && String(x.id) === String(it.id));
    if (i >= 0) return i;
  }
  const cle = cleArticle(it);
  return liste.findIndex((x, k) => !pris.has(k) && cleArticle(x) === cle);
}

export function fusionnerSynchro(local, serveur, base) {
  const L = (Array.isArray(local) ? local : []).filter(estArticle);
  const S = (Array.isArray(serveur) ? serveur : []).filter(estArticle);
  const B = Array.isArray(base) ? base.filter(estArticle) : null;
  const prisS = new Set();
  const prisB = new Set();
  const paires = [];
  for (const l of L) {
    const si = trouver(S, l, prisS);
    if (si >= 0) prisS.add(si);
    const bi = B ? trouver(B, l, prisB) : -1;
    if (bi >= 0) prisB.add(bi);
    const s = si >= 0 ? S[si] : null;
    const b = bi >= 0 ? B[bi] : null;
    if (s) {
      let it;
      if (!B) it = avecPrecisionDe({ ...s, ...l, qty: Math.max(qteArticle(l), qteArticle(s)) }, s);
      else if (b) it = fusionnerArticle(l, s, b);
      // Ajouté des deux côtés : celui d'ici, avec la personne et la précision choisies de l'autre côté.
      else it = avecPrecisionDe(l.assigne == null && s.assigne != null ? { ...l, assigne: s.assigne } : l, s);
      paires.push({ it, si, bi });
    } else if (!(b && pareil(l, b))) {
      // Absent du serveur : gardé, sauf s'il y était à la dernière synchro et n'a pas bougé ici
      // (supprimé depuis un autre appareil).
      paires.push({ it: l, si: -1, bi });
    }
  }
  S.forEach((s, si) => {
    if (prisS.has(si)) return;
    // Présent à la dernière synchro mais plus ici : supprimé (ou retiré) sur cet appareil.
    const bi = B ? trouver(B, s, prisB) : -1;
    if (bi >= 0) { prisB.add(bi); return; }
    paires.push({ it: s, si, bi: -1 });
  });
  return (B ? ordonner(paires) : paires).map((p) => p.it);
}
