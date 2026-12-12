// Règles pures de Ma Liste (sans React Native) : testées à part.

const estArticle = (it) => !!it && typeof it === 'object';

const enSelection = (selection, it) => !!selection && it.id != null && (
  typeof selection.has === 'function' ? selection.has(it.id) : Array.isArray(selection) && selection.includes(it.id)
);

/**
 * Articles choisis en mode sélection (non barrés). `selection` : Set ou tableau
 * d'ids, gardé en mémoire seulement (le drapeau `selected` stocké n'y entre pas).
 */
export function articlesSelectionnes(items, selection) {
  return (Array.isArray(items) ? items : []).filter((it) => estArticle(it) && !it.crossed && enSelection(selection, it));
}

/**
 * Articles envoyés vers « Comparer ma liste » : jamais les barrés. En mode
 * sélection, seuls les articles choisis partent ; sinon tous les non barrés.
 */
export function articlesAEnvoyer(items, selection) {
  const actifs = (Array.isArray(items) ? items : []).filter((it) => estArticle(it) && !it.crossed);
  if (selection == null) return actifs;
  return actifs.filter((it) => enSelection(selection, it));
}

/** Sélection après un appui sur un article : ajouté ou retiré (nouveau Set). */
export function basculerDansSelection(selection, id) {
  const next = new Set(selection || []);
  if (next.has(id)) next.delete(id); else next.add(id);
  return next;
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

/**
 * Quantité montrée sur la ligne, seulement quand elle apporte une info :
 * « ×2 », « 500 g ». Vide pour une seule pièce (rien à afficher).
 */
export function quantiteVisible(item) {
  if (!estArticle(item)) return '';
  const q = Number(item.qty);
  const qte = Number.isFinite(q) && q > 0 ? q : 1;
  if (item.unit && item.unit !== 'u') return `${qte} ${item.unit}`;
  return qte > 1 ? `×${qte}` : '';
}
