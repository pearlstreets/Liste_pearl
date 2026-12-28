// Placard : ce qu'un foyer a d'ordinaire chez lui (sel, huile, épices courantes), jamais mis dans les courses.
// Le catalogue marque aussi `pantry` des produits mesurés à la cuillère ou vendus en bocal que presque personne
// n'a d'avance : sans eux le plat n'existe pas, ils s'achètent donc comme les autres.
export const PLACARD_A_ACHETER = new Set([
  // aliments du plat
  'escargots',
  'crozets',
  'chataigne',
  'noix-pecan',
  'haricot-azuki',
  'soja-noir',
  'champignon-noir',
  'wakame',
  'kombu',
  'riz-souffle',
  'graines-tournesol',
  'graines-lin',
  'graisse-canard',
  'saindoux',
  // pâtes et condiments qui font le plat
  'pate-curry-jaune',
  'pate-curry-korma',
  'pate-curry-massaman',
  'pate-curry-rouge',
  'pate-curry-vert',
  'pate-tikka-masala',
  'pate-aji-amarillo',
  'pate-miso',
  'pate-tamarin',
  'tamarin',
  'gochujang',
  'gochugaru',
  'doenjang',
  'dashi',
  'mirin',
  'kecap-manis',
  'sauce-hoisin',
  'vinaigre-noir',
  'vin-shaoxing',
  'melasse',
  'melasse-grenade',
  'raifort',
  'berbere',
  'poudre-colombo',
  'kinako',
  'matcha',
  'extrait-pandan',
  'huile-argan',
  'cognac',
  'madere',
  'bitters-aromatiques',
  'ecorce-quinquina',
  // fabrication maison
  'agar',
  'presure',
  'nigari',
  'ferment-tempeh',
  'acide-citrique',
  'sirop-glucose',
]);

/** Vrai si l'ingrédient est supposé déjà là chez tout le monde. */
export function supposeChezSoi(key, ing) {
  return !!(ing && ing.pantry) && !PLACARD_A_ACHETER.has(key);
}
