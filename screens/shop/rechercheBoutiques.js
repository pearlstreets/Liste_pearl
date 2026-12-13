// Recherche de l'onglet Boutiques : une boutique répond si CHAQUE mot tapé
// commence un mot de son nom, de son adresse ou de sa ville (sans accent ni
// casse : « par » trouve « Paris » mais plus « Sparte » ni « Coparis »).
// Sinon elle répond par un de ses produits (même règle sur le nom du
// produit) : ce produit est rendu pour être montré sur la carte, aucune
// boutique n'apparaît sans que la raison soit visible. Fonctions pures.

export function cleRecherche(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Mots d'un texte : coupés aux espaces et à la ponctuation (pas de classe
// Unicode \p{…}, pour tous les moteurs JS).
const SEPARATEURS = /[\s.,;:!?'’"«»()[\]{}\/\\|&+*#@_\-–—]+/;
function motsDe(texte) {
  return cleRecherche(texte).split(SEPARATEURS).filter(Boolean);
}

/** Vrai si chaque mot de la recherche commence un mot du texte. */
export function commenceUnMot(texte, recherche) {
  const termes = motsDe(recherche);
  if (!termes.length) return false;
  const mots = motsDe(texte);
  if (!mots.length) return false;
  return termes.every((t) => mots.some((m) => m.startsWith(t)));
}

/**
 * Boutiques qui répondent à `q` : { boutiques, produitParId } où produitParId
 * (Map id texte -> nom du produit) donne le produit trouvé quand ni le nom ni
 * l'adresse ne répondent. Recherche vide : la liste telle quelle.
 */
export function chercherBoutiques(boutiques, q) {
  const base = Array.isArray(boutiques) ? boutiques : [];
  const produitParId = new Map();
  if (!motsDe(q).length) return { boutiques: base, produitParId };
  const out = base.filter((s) => {
    if (!s) return false;
    const fiche = [s.name, s.address, s.city].filter(Boolean).join(' ');
    if (commenceUnMot(fiche, q)) return true;
    const p = (Array.isArray(s.products) ? s.products : []).find((x) => x && commenceUnMot(x.name, q));
    if (!p) return false;
    if (s.id != null) produitParId.set(String(s.id), String(p.name));
    return true;
  });
  return { boutiques: out, produitParId };
}
