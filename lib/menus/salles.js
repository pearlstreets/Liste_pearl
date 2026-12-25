// Salles et studios de l'accueil Muscu : sous-catégories lues sur Pearl Streets, regroupement par boutique et
// recherche sur le plan du téléphone (sans module natif, lu par components/menus/muscu/SallesPearl.js et ses tests).

/** Une entrée par sous-catégorie du site ; `genre` = filtre et ligne sous le nom (clé muscu.salles_g_<genre>). */
export const SOURCES = [
  { categorie: 'experiences', sous: 'gym_fitness', genre: 'salle' },
  { categorie: 'experiences', sous: 'crossfit', genre: 'salle' },
  { categorie: 'relaxation', sous: 'yoga', genre: 'yoga' },
  { categorie: 'relaxation', sous: 'pilates', genre: 'pilates' },
  { categorie: 'experiences', sous: 'martial_arts', genre: 'combat' },
  { categorie: 'experiences', sous: 'combat_sports', genre: 'combat' },
  { categorie: 'experiences', sous: 'dance_classes', genre: 'danse' },
];
export const GENRES = ['salle', 'yoga', 'pilates', 'combat', 'danse'];

/**
 * Listes reçues (même ordre que SOURCES, null si illisible) -> une carte par boutique, avec tous ses genres.
 * Une annonce d'une autre sous-catégorie (serveur ancien, filtre ignoré) ne compte pas ; les coachs, déjà
 * montrés dans leur rubrique, non plus (`exclus` = ids).
 */
export function regrouper(listes, exclus = []) {
  const dehors = new Set(exclus.map(String));
  const parId = new Map();
  SOURCES.forEach((src, i) => {
    for (const sh of Array.isArray(listes[i]) ? listes[i] : []) {
      const products = (sh.products || []).filter((p) => p.subcategorySlug === src.sous);
      if (!products.length || dehors.has(String(sh.id))) continue;
      const id = String(sh.id);
      const deja = parId.get(id);
      if (!deja) {
        parId.set(id, { ...sh, products, categorie: src.categorie, genres: [src.genre] });
        continue;
      }
      deja.products = [...deja.products, ...products];
      if (!deja.genres.includes(src.genre)) deja.genres.push(src.genre);
    }
  });
  return [...parId.values()];
}

/** Genres qui ont au moins une boutique, dans l'ordre de GENRES. */
export function genresPresents(salles) {
  return GENRES.filter((g) => (salles || []).some((x) => x.genres.includes(g)));
}

/** Recherche sur le plan du téléphone, autour de la ville connue sinon autour de soi. */
export function urlPlan(recherche, lieu, os) {
  const ville = lieu ? String(lieu.city || lieu.postalCode || '').trim() : '';
  const q = encodeURIComponent([recherche, ville].filter(Boolean).join(' '));
  return os === 'ios'
    ? `https://maps.apple.com/?q=${q}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`;
}
