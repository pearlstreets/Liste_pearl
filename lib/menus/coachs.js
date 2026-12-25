// Coachs Pearl Streets de l'accueil Muscu : adresse de la page du coach et tri par proximité (sans module natif,
// lu par components/menus/muscu/CoachsPearl.js et ses tests).
export const CATEGORIE = 'experiences';
export const SOUS_CATEGORIE = 'sports_coaching';
const SITE = 'https://pearlstreets.com';

/** Même règle que le site (WebsiteUser/utils/shopUrl.js buildShopUrl) : /<catégorie>/<nom>_<3 car. du ref_code>. */
export function urlCoach(nom, refCode, categorie = CATEGORIE) {
  let slug =
    String(nom || 'shop')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '_')
      .replace(/^_+|_+$/g, '') || 'shop';
  if (slug.includes('-') && slug.includes('_')) slug = slug.replace(/_/g, '-');
  const prefixe = refCode ? String(refCode).slice(0, 3).toUpperCase() : '';
  return `${SITE}/${categorie}/${prefixe ? `${slug}_${prefixe}` : slug}`;
}

const sansAccent = (x) =>
  String(x || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const PAYS =
  /\s+(France|Belgique|Belgium|Suisse|Switzerland|Luxembourg|Monaco|Espagne|Spain|Italie|Italy|Allemagne|Germany|United Arab Emirates|UAE|Émirats arabes unis)$/i;

/** Ville lue dans l'adresse (« 12 rue X, 13008 Marseille France » → « Marseille »), '' sinon. */
export function villeDe(adresse) {
  const m = String(adresse || '').match(/\b\d{4,5}\s+([^,\d]+)/);
  return m ? m[1].trim().replace(PAYS, '').trim() : '';
}

/** Proximité grossière sans position : 2 même ville, 1 même département, 0 sinon. */
export function proximite(adresse, lieu) {
  if (!lieu) return 0;
  const a = sansAccent(adresse);
  const ville = sansAccent(lieu.city).trim();
  if (ville && a.includes(ville)) return 2;
  const dep = String(lieu.postalCode || '')
    .trim()
    .slice(0, 2);
  if (dep.length === 2 && new RegExp(`\\b${dep}\\d{3}\\b`).test(a)) return 1;
  return 0;
}

/** Le plus proche d'abord, sinon l'ordre reçu ; `max` cartes au plus. */
export function trierParProximite(liste, lieu, max = 12) {
  return (liste || [])
    .map((c, i) => ({ c, i, p: proximite(c.address, lieu) }))
    .sort((x, y) => y.p - x.p || x.i - y.i)
    .slice(0, max)
    .map((x) => x.c);
}
