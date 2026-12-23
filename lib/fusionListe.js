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
    else if (achete >= 0) base[achete] = { ...base[achete], qty: p.qty, crossed: false, selected: true, crossedAt: Date.now() };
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
//    un article modifié localement garde la version locale.
// Renvoie une NOUVELLE liste au même format, les entrées ne sont pas modifiées.
const estArticle = (it) => !!it && typeof it === 'object' && !Array.isArray(it);
const cleArticle = (it) => `${String(it.name || '').trim().toLowerCase()}|${it.unit || 'u'}`;
const qteArticle = (it) => Number(it.qty) || 1;
const pareil = (a, b) =>
  cleArticle(a) === cleArticle(b) &&
  qteArticle(a) === qteArticle(b) &&
  !!a.crossed === !!b.crossed &&
  !!a.selected === !!b.selected;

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
  const out = [];
  for (const l of L) {
    const si = trouver(S, l, prisS);
    if (si >= 0) prisS.add(si);
    const bi = B ? trouver(B, l, prisB) : -1;
    if (bi >= 0) prisB.add(bi);
    const s = si >= 0 ? S[si] : null;
    const b = bi >= 0 ? B[bi] : null;
    if (s) {
      if (!B) out.push({ ...s, ...l, qty: Math.max(qteArticle(l), qteArticle(s)) });
      else if (b && pareil(l, b) && !pareil(s, b)) out.push({ ...s, id: l.id });
      else out.push(l);
    } else if (!(b && pareil(l, b))) {
      // Absent du serveur : gardé, sauf s'il y était à la dernière synchro et n'a pas bougé ici
      // (supprimé depuis un autre appareil).
      out.push(l);
    }
  }
  S.forEach((s, si) => {
    if (prisS.has(si)) return;
    // Présent à la dernière synchro mais plus ici : supprimé (ou retiré) sur cet appareil.
    const bi = B ? trouver(B, s, prisB) : -1;
    if (bi >= 0) { prisB.add(bi); return; }
    out.push(s);
  });
  return out;
}
