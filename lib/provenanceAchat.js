// Provenance d'un article du panier : la liste (la mienne ou une liste reçue) et le nom d'article qui l'ont
// demandé. Gardée sur la ligne du panier (`achat`), elle sert à cocher cet article, dans cette liste
// seulement, une fois le paiement réussi (lib/cocherAchats.js). Jamais écrite dans l'historique ni envoyée
// au panier du compte. Fonctions pures.

/** Au-delà, un article laissé au panier ne coche plus rien : la liste a eu le temps de changer. */
export const DELAI_PROVENANCE_MS = 14 * 24 * 3600 * 1000;

const PARTAGE = 'partage:';
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Nom normalisé du contrat serveur : minuscules, espaces rognés. */
export const nomDeListe = (s) => String(s || '').trim().toLowerCase();
const cle = (p) => `${p.listId}|${nomDeListe(p.nom)}`;

/** Identifiant d'origine d'une liste reçue, distinct de ceux de mes listes. */
export const idListeRecue = (shareId) => PARTAGE + shareId;
export const estListeRecue = (listId) => String(listId || '').startsWith(PARTAGE);

const valides = (v) =>
  (Array.isArray(v) ? v : []).filter((p) => estObjet(p) && p.listId && nomDeListe(p.nom) && Number.isFinite(p.t));

/** Provenances réunies, sans doublon (même liste, même nom : la plus récente). */
export function unirProvenance(a, b) {
  const parCle = new Map();
  [...valides(a), ...valides(b)].forEach((p) => {
    const vu = parCle.get(cle(p));
    if (!vu || p.t > vu.t) parCle.set(cle(p), p);
  });
  return [...parCle.values()];
}

/** L'article avec cette provenance en plus (le même s'il n'y a rien à ajouter). */
export function avecProvenance(it, achat) {
  if (!it || !valides(achat).length) return it;
  return { ...it, achat: unirProvenance(it.achat, achat) };
}

/** L'article sans provenance : historique des commandes, quantité restante d'un article déjà payé. */
export function sansProvenance(it) {
  if (!it || it.achat === undefined) return it;
  const { achat, ...reste } = it;
  return reste;
}

/**
 * Provenance d'un article envoyé à la comparaison ({ name, listId, ownerId? }). Rien si sa liste est inconnue,
 * ni pour une liste reçue sans propriétaire (liste nommée : lecture seule, elle ne se coche pas).
 */
export function provenanceArticle(article, maintenant = Date.now()) {
  if (!estObjet(article) || !article.listId || !nomDeListe(article.name)) return [];
  const listId = String(article.listId);
  const recue = estListeRecue(listId);
  if (recue && article.ownerId == null) return [];
  return [{ listId, ...(recue ? { ownerId: article.ownerId } : {}), nom: String(article.name).trim(), t: maintenant }];
}

/** Ce qu'il faut cocher après le paiement de `articles` : { recues: [{ ownerId, noms }], miennes: [{ listId, noms }] }. */
export function cochesAFaire(articles, maintenant = Date.now()) {
  const recues = new Map();
  const miennes = new Map();
  const toutes = (Array.isArray(articles) ? articles : []).reduce((l, it) => unirProvenance(l, it && it.achat), []);
  toutes.filter((p) => maintenant - p.t < DELAI_PROVENANCE_MS).forEach((p) => {
    const recue = estListeRecue(p.listId);
    if (recue && p.ownerId == null) return;
    const groupes = recue ? recues : miennes;
    const id = String(recue ? p.ownerId : p.listId);
    if (!groupes.has(id)) groupes.set(id, { ...(recue ? { ownerId: p.ownerId } : { listId: id }), noms: [] });
    groupes.get(id).noms.push(p.nom);
  });
  return { recues: [...recues.values()], miennes: [...miennes.values()] };
}
