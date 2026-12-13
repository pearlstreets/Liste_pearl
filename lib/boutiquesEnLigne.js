// Boutiques hors ligne jamais montrées : fonctions pures (aucune dépendance à
// React Native), testées dans __tests__/boutiques-en-ligne.test.js.
// La liste fraîche du serveur (products-by-category) ne porte que les boutiques
// publiables. Tout ce qui vient d'ailleurs (liste gardée sur le téléphone,
// favoris, résultats de recherche) est confronté à elle avant d'être montré.
// Les favoris restent enregistrés : ils sont seulement cachés tant que la
// boutique est hors ligne.

/** Âge maximal de la liste gardée sur le téléphone : au-delà, elle est ignorée. */
export const AGE_MAX_LISTE_LOCALE_MS = 24 * 60 * 60 * 1000;

const idDe = (s) => (s && s.id != null && s.id !== '' ? String(s.id) : '');
const nomDe = (s) => String((s && s.name) || '').trim();

/** Vrai si la liste gardée (enregistrée à `at`, en ms) peut encore servir d'aperçu. */
export function listeLocaleValable(at, maintenant = Date.now()) {
  const n = Number(at);
  if (!Number.isFinite(n) || n <= 0) return false;
  const age = maintenant - n;
  return age >= 0 && age < AGE_MAX_LISTE_LOCALE_MS;
}

/**
 * Ids des boutiques passées hors ligne : présentes dans l'ancienne liste,
 * absentes de la liste fraîche. `deja` (Set) : ids déjà connus hors ligne ;
 * une boutique revenue dans la liste fraîche en sort. Renvoie un nouveau Set.
 */
export function majHorsLigne(ancienne, fraiche, deja) {
  const out = new Set(deja instanceof Set ? deja : []);
  const enLigne = new Set((Array.isArray(fraiche) ? fraiche : []).map(idDe).filter(Boolean));
  (Array.isArray(ancienne) ? ancienne : []).forEach((s) => {
    const id = idDe(s);
    if (id && !enLigne.has(id)) out.add(id);
  });
  enLigne.forEach((id) => out.delete(id));
  return out;
}

/**
 * Boutiques à montrer : sans celles connues hors ligne (`horsLigne`, Set
 * d'ids) et, si `enLigne` (Set d'ids de la liste fraîche complète) est
 * connu, seulement celles qui y figurent. Rend le même tableau si rien
 * n'est retiré.
 */
export function retirerHorsLigne(shops, { horsLigne = null, enLigne = null } = {}) {
  const liste = Array.isArray(shops) ? shops : [];
  const hl = horsLigne instanceof Set && horsLigne.size ? horsLigne : null;
  const el = enLigne instanceof Set && enLigne.size ? enLigne : null;
  if (!hl && !el) return liste;
  const out = liste.filter((s) => {
    const id = idDe(s);
    if (!id) return true;
    if (hl && hl.has(id)) return false;
    if (el && !el.has(id)) return false;
    return true;
  });
  return out.length === liste.length ? liste : out;
}

/**
 * Boutiques favorites (noms, KEY_FAV_SHOPS) visibles : seulement celles de
 * la liste des boutiques montrée. Liste pas encore lue (vide) : aucun favori
 * visible (rien n'est affirmé avant de savoir).
 */
export function favorisVisibles(favNoms, shops) {
  const noms = new Set((Array.isArray(shops) ? shops : []).map(nomDe).filter(Boolean));
  return (Array.isArray(favNoms) ? favNoms : [])
    .map((n) => String(n || '').trim())
    .filter((n) => n && noms.has(n));
}

/**
 * Nombre de boutiques favorites à afficher (FavoritesScreen) : null tant que
 * rien n'est su (favoris pas lus, ou liste des boutiques pas encore lue alors
 * qu'il y a des favoris), sinon le nombre de favoris en ligne.
 */
export function compteFavorisVisibles(favNoms, shops) {
  if (!Array.isArray(favNoms)) return null;
  if (favNoms.length === 0) return 0;
  if (!Array.isArray(shops) || shops.length === 0) return null;
  return favorisVisibles(favNoms, shops).length;
}
