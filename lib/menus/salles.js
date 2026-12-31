// Salles et studios de l'accueil Muscu : sous-catégories lues sur Pearl Streets, regroupement par boutique,
// lieux autour de soi et carte (sans module natif, lu par components/menus/muscu/SallesPearl.js et ses tests).
import { proximite } from './coachs';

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

/** Genres Pearl Streets montrés en tête de chaque liste. */
export const GENRES_LISTE = { salle: ['salle'], yoga: ['yoga', 'pilates'] };

/** Adresse de l'API des lieux autour de soi ; position arrondie à une centaine de mètres. */
export function cheminLieux(genre, ou) {
  const base = `/users/sejours/lieux-sport/?genre=${genre}`;
  if (ou && Number.isFinite(ou.lat) && Number.isFinite(ou.lng))
    return `${base}&lat=${ou.lat.toFixed(3)}&lng=${ou.lng.toFixed(3)}`;
  return `${base}&ville=${encodeURIComponent((ou && ou.ville) || '')}`;
}

/** Moins de 2 km entre deux points : même quartier, même ville. */
export function proche(a, b) {
  if (!a || !b) return false;
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6371 < 2;
}

/** Position gardée sur le téléphone : à une centaine de mètres près. */
export const arrondir = ({ lat, lng }) => ({
  lat: Number(lat.toFixed(3)),
  lng: Number(lng.toFixed(3)),
});

/** Réponse de l'API : la liste, « inconnue » pour une ville introuvable (on la redemande), sinon « panne ». */
export function lireLieux(r) {
  if (r && r.statusCode === 400) return { etat: 'inconnue', rep: null };
  const d = r && r.data;
  return d && Array.isArray(d.lieux) ? { etat: 'ok', rep: d } : { etat: 'panne', rep: null };
}

/** Boutiques Pearl Streets du genre demandé, dans la ville où l'on cherche (pas celle du profil). */
export function perlesAutour(boutiques, genre, autour) {
  return (boutiques || [])
    .filter((b) => b.genres.some((g) => GENRES_LISTE[genre].includes(g)))
    .filter((b) => proximite(b.address, autour) > 0);
}

/** Distance en km, une décimale sous 10 km, dans les chiffres de la langue. */
export function kmLisible(metres, langue) {
  const km = Math.max(0.1, (Number(metres) || 0) / 1000);
  const n = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  try {
    return n.toLocaleString(langue);
  } catch {
    return String(n);
  }
}

/** Zone de carte qui montre le centre et les lieux les plus proches. */
export function zoneCarte(centre, lieux) {
  const pts = [centre, ...(lieux || []).slice(0, 12)].filter(
    (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)
  );
  if (!pts.length) return null;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const milieu = (l) => (Math.min(...l) + Math.max(...l)) / 2;
  const ecart = (l) => Math.max(0.01, (Math.max(...l) - Math.min(...l)) * 1.4);
  return {
    latitude: milieu(lats),
    longitude: milieu(lngs),
    latitudeDelta: ecart(lats),
    longitudeDelta: ecart(lngs),
  };
}

/** Itinéraire vers un lieu, seulement quand on touche « Itinéraire ». */
export function urlItineraire(lieu, os) {
  const but = `${lieu.lat},${lieu.lng}`;
  return os === 'ios'
    ? `https://maps.apple.com/?daddr=${but}&q=${encodeURIComponent(lieu.nom)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${but}`;
}
