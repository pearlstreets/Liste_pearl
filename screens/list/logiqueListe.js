// Règles pures de Ma Liste (sans React Native) : testées à part.

const estArticle = (it) => !!it && typeof it === 'object';

/** Articles cochés et non barrés (sélection). */
export function articlesCoches(items) {
  return (Array.isArray(items) ? items : []).filter((it) => estArticle(it) && !it.crossed && (it.selected || it.checked));
}

/**
 * Articles envoyés vers « Comparer ma liste » : jamais les barrés. S'il y a une
 * sélection, seul le coché part ; sinon tous les non barrés.
 */
export function articlesAEnvoyer(items) {
  const actifs = (Array.isArray(items) ? items : []).filter((it) => estArticle(it) && !it.crossed);
  const coches = actifs.filter((it) => it.selected || it.checked);
  return coches.length > 0 ? coches : actifs;
}

/**
 * Retire les articles pour lesquels `doitRetirer` est vrai. Rend la liste gardée
 * et les articles retirés avec leur position d'origine (pour « Annuler »).
 */
export function retirerArticles(items, doitRetirer) {
  const liste = Array.isArray(items) ? items : [];
  const gardes = [];
  const retires = [];
  liste.forEach((it, index) => {
    if (estArticle(it) && doitRetirer(it)) retires.push({ item: it, index });
    else gardes.push(it);
  });
  return { items: gardes, retires };
}

/**
 * Remet des articles retirés à leur place d'origine dans la liste actuelle
 * (bornée à sa longueur). Un article déjà présent (même id) n'est pas doublé.
 * Même tableau rendu si rien n'est à remettre.
 */
export function restaurerArticles(courant, retires) {
  const liste = Array.isArray(courant) ? courant.slice() : [];
  const ids = new Set(liste.filter(estArticle).map((it) => it.id));
  const aRemettre = (Array.isArray(retires) ? retires : [])
    .filter((r) => r && estArticle(r.item) && !(r.item.id != null && ids.has(r.item.id)))
    .sort((a, b) => a.index - b.index);
  if (aRemettre.length === 0) return Array.isArray(courant) ? courant : liste;
  aRemettre.forEach((r) => {
    const pos = Math.max(0, Math.min(Number.isFinite(r.index) ? r.index : liste.length, liste.length));
    liste.splice(pos, 0, r.item);
  });
  return liste;
}

/** Quantité affichée en texte sur la ligne : « 2 », « 500 g ». */
export function libelleQuantite(item) {
  if (!estArticle(item)) return '1';
  const q = Number(item.qty);
  const qte = Number.isFinite(q) && q > 0 ? q : 1;
  return item.unit && item.unit !== 'u' ? `${qte} ${item.unit}` : String(qte);
}
